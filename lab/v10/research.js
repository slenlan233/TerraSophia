'use strict'
const localKeys=['m','temp','s','g','f','n','humid','dust','hardy','organic','vapor','pressure','snow','fire','flood',...species]
const globalKeys=['tide','deer','wolf']
const binaryKeys=['fire','flood',...species]
const topics=[...globalKeys,...localKeys]
const globalTarget=k=>globalKeys.includes(k)
const controls=['m','s','g','f','n','dust']
const titleOf=k=>pretty(k)+' · 次日'+(binaryKeys.includes(k)?'概率':'数值')
function sense(w,i){
 const a=w.a,b=w.geo,h=w.sky,v=w.flags(i)
 const out={day:w.day,x:i%w.W,y:Math.floor(i/w.W),z:a.bed[i]/1800,lat:b.lat[i]/90,tide:h.tide,wind:a.u[i],rain:sensor(w,i,'flow'),ice:sensor(w,i,"ice"),air:sensor(w,i,'air'),leaf:sensor(w,i,'leaf'),light:sensor(w,i,'light'),pool:sensor(w,i,'pool'),cloud:sensor(w,i,'cloud'),soil:sensor(w,i,'soil'),evap:sensor(w,i,'evap'),drain:sensor(w,i,'drain')}
 for(const k of localKeys)if(a[k])out[k]=k==='fire'?+(a[k][i]>0):sensor(w,i,k)
 for(let j=0;j<3;j++)out[species[j]]=+(!!(v&(1<<j)))
 const ns=w.near(i).map(j=>publicCell(w,i)&&!publicCell(w,j)?i:j)
 for(const k of ['m','s','temp','g','f','fire','dust','humid','hardy'])out['nb_'+k]=mean(ns.map(j=>sensor(w,j,k)))
 return out
}
function withHistory(now,old){
 const x={...now}
 for(const k of ['m','temp','s','g','n','humid','dust','tide','rain','f','deer','wolf'])if(k in x)x['lag_'+k]=(old||now)[k]
 return x
}
function globalObs(w){return regionSignals(w,stationIds(w,false))}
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
function detect(frames,book,meta={},subset=topics){
 if(frames.length<3)return []
 const latest=frames.slice(-18),rank=[]
 const index=new Map(book.map(e=>[e.id,e.k])),depend=new Map(),by=new Map()
 for(const p of book){if(!by.has(p.k))by.set(p.k,[]);by.get(p.k).push(p);for(const k of new Set(p.deps.map(j=>index.get(j))))depend.set(k,(depend.get(k)||0)+1)}
 const local=toRows(latest,'m'),responses=latest.slice(1).flatMap(f=>f.local)
 for(const k of subset){
  const global=globalTarget(k),rows=global?toRows(frames,k):local.map((p,j)=>({x:p.x,y:responses[j][k]})),vals=rows.map(r=>r.y),{sd}=moment(vals)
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
  const past=by.get(k)||[],last=past.at(-1)
  const uncertainty=last?.test?.failed?1.35:last?.status==='支持'?.36:last?1.17:1
  const cost=global?.75:1.2
  const value=(.47+Math.min(1.3,err/sd)+.22*Math.min(4,anomaly)+Math.abs(signals[0][1])+(power>.82?1.7:0))*uncertainty/cost
  const diversity=last&&last.status==='证据不足'?.53:1
  const recency=last?clamp((frames.at(-1).day-last.end)/38,.04,1):1
  const links=depend.get(k)||0
  const debt=last?.stale||false
  const gap=meta.gaps?.[k]||0
  const stalls=past.slice(-3).filter(e=>e.status!=='支持').length
  const bonus=(1+Math.min(.8,links*.14)+(debt?.6:0)+Math.min(.9,gap*.18))*(stalls===3?.58:1)
  const score=bonus*diversity*value*recency/(1+past.length*.32)*(global&&frames.length<24?.27:1)
  const transferLoss=past.slice(-3).filter(e=>e.previous?.skill<0||e.test?.failed).length
  const coverage=!global&&!past.length?1.36:1
  const scaleSignal=(meta.campaigns?.at(-1)?.memory||[]).find(v=>v.k===k&&v.gain>.1&&v.validationGain>.1)
  rank.push({k,score:score*coverage*(scaleSignal?1.18:1)/(1+.22*transferLoss),links,debt,stalls,gap,period,power,err,sd,anomaly,signal:signals[0],reason:(period&&power>.82?'滞后 '+period+' 天相关 '+fmt(power,2)+'。':'')+'日变化与'+pretty(signals[0][0])+'的相关系数 '+fmt(signals[0][1],2)+'，最大变幅 '+fmt(anomaly,1)+'σ。'})
 }
 return rank.sort((a,b)=>b.score-a.score)
}
function learn(frames,k,book,manual=null,priorMethods={}){
 const global=globalTarget(k),binary=binaryKeys.includes(k),prior=book.filter(e=>e.k===k)
 const source=global?frames.slice(-96):frames.slice(-22)
 const rows=toRows(source,k)
 if(rows.length<8)throw Error('观测记录不足，请先推进时间')
 const level=Math.min(2,(priorMethods[k]||0)+prior.filter(e=>e.status!=='支持'||e.test?.failed).length)
 const refs=[]
 for(const e of book.slice().reverse()){
  if(e.status==='支持'&&!e.stale&&!e.test?.failed&&!(e.dose?.error>e.dose?.zero)&&(!global||globalTarget(e.k))&&e.k!==k&&!e.deps.length&&e.model.cost<7&&!refs.some(t=>t.k===e.k)){
   refs.push({...e,global:globalTarget(e.k)})
   if(refs.length===4)break
  }
 }
 const trials=book.filter(p=>p.k===k&&p.test?.training).slice(-5)
 const interventions=trials.flatMap(p=>p.test.training)
 const models=search(rows,{level,binary,offset:global||binary?null:k,periodic:global,exclude:binary?[k,'lag_'+k]:[],refs,interventions,maxTerms:level+3})
 const ablated=!manual&&refIds(models[0]).length?search(rows,{level,binary,offset:global||binary?null:k,periodic:global,exclude:binary?[k,'lag_'+k]:[],interventions,maxTerms:level+3})[0]:null
 if(manual){
  const model=manual.ast!=null?{ast:manual.ast,terms:[],binary,cost:manual.cost,weight:null}:{terms:[manual.factor],beta:[manual.slope],c:manual.intercept,binary,cost:2,weight:null}
  model.err=mean(losses(model,rows.slice(Math.floor(rows.length*.76))));models.unshift(model)
 }
 return {k,models,ablated,used:interventions.length,n:rows.length,level,first:source[0].day,day:source.at(-1).day}
}
function proposal(h,frame,prev,ids,history,defs=[]){
 const {k,models}=h
 if(globalTarget(k))return null
 let best=null
 for(let j=0;j<ids.length;j++){
  const x=localInput(frame,prev,j)
  const base=models.map(m=>predict(m,x))
  for(const key of controls)for(const value of [.06,.45,.94]){
   if(Math.abs(x[key]-value)<.15||key===k)continue
   const modified=stampFeatures({...x,[key]:value},[],defs),effects=models.map((m,i)=>predict(m,modified)-base[i])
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
  this.a=labIndependent10(w);this.b=this.a.clone();this.i=i;this.k=k;this.start=w.day;this.history=[];this.edits=[]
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
  if(this.history.length+n>96)throw Error('每次实验最多 96 天')
  for(let i=0;i<n;i++){this.a.step();this.b.step();this.history.push(this.read())}
  return this.read()
 }
 receipt(){return {i:this.i,k:this.k,start:this.start,edits:this.edits,history:this.history,cost:2*this.history.length}}
}
function blankBook(){return {thermal:[],counter:{},strategy:{},randomCalls:0,netHistory:[],funding:[],review:{},paths:[],eco:[],procedures:[],decisions:[],charges:{},processes:[],campaigns:[],usage:{calls:0,policyMs:0,tokens:null,apiCost:null},latent:[],defs:[],gaps:{},models:[],methods:{},papers:[],trials:[],spent:0,seq:0,invalid:[],totalSteps:0,notes:[]}}
const cloneData=x=>JSON.parse(JSON.stringify(x))
const toolSchema={
 install_gauge:[],get_gauge:[],derive_relation:[],recall:['k'],thermal_probe:[],group_test:[],blind_test:[],food_test:[],research_paths:['i'],run_program:['ops'],get_methods:[],trace_exchange:['i'],get_traces:[],investigate_balance:[],get_balance:[],balance_readings:[],check_equation:['k','ast'],predict_column:['run','days','value'],study_system:[],get_system:[],column_test:[],probe_water:["i","value","days"],discover_ast:["k"], register_expression:['k','ast'],define_variable:['ast'],infer_field:[],get_fields:[],get_unknowns:[],get_trials:[],dose_series:["i","key","k","days"],forecast_patch:["i","days"],get_forecasts:[],read_forecast:["k","days"],
 observe_region:['i','radius'],observe_history:['days'],detect_anomalies:[],fit_model:['k'],register_hypothesis:['k','factor','slope','intercept'],
 predict:['id','i'],create_experiment:['i','k'],intervene:['key','value','radius'],simulate:['days'],measure:[],search_knowledge:[],plan_research:['k'],evaluate_hypothesis:['id']
}
function check(ok,msg='参数不在允许范围'){if(!ok)throw Error(msg)}
const inRange=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi
function applyBook(book,e){
 e.kind=e.status!=='支持'?'未确认':!e.test?'经验预测':e.test.failed?'干预不符':Math.abs(e.test.history[0].diff)>Math.max(1e-5,2*e.test.error)?'单次干预支持':'响应未辨明'
 book.papers.push(e)
 for(const old of book.papers.slice(-50)){
  if(old.k===e.k&&old.status==='支持'&&!old.stale&&old.id!==e.id&&e.previous?.id===old.id&&e.previous.skill<-.15){
   invalidation(book.papers,old.id);retire10(book,old.id)
  }
 }
 if(e.status!=='支持'){
  for(const old of book.papers)if(old.k===e.k&&old.id!==e.id&&old.status==='支持'&&formula(old.model)===formula(e.model)){
   invalidation(book.papers,old.id);retire10(book,old.id)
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
 #survey
 #sweeps=[]
 #audits={}
 #tracerAudit=[]
 get limited(){return this.#world.limited}
 get tracerAudit(){return cloneData(this.#tracerAudit)}
 get audits(){return cloneData(this.#audits)}
 constructor(w,agent=new SymbolicScientist()){
  this.#world=w;this.agent=agent;this.ids=stationIds(w,false);this.#hidden=stationIds(w,true)
  this.frames=[observeFrame(w,this.ids)];this.#shadow=[observeFrame(w,this.#hidden)]
  this.revision=0;this.book=blankBook();this.pending=null;setCredits(this,w.resources,0,true);this.last=null
  this.#survey=surveyDesign(w);this.#sweeps.push(sweep(w,this.#survey))
 }
 snapshot(){
  return {cursor10:this.cursor10,fit10:this.fit10&&structuredClone(this.fit10),cold:this.cold?.slice()||[],queue:this.queue,cacheDay:this.cacheDay,waiting:this.waiting,credit:{...this.credit},tracerAudit:this.#tracerAudit,twin:twinSnapshot(this.twin),budget:this.budget,sweeps:this.#sweeps.slice(),audits:{...this.#audits},frames:this.frames.slice(),shadow:this.#shadow.slice(),book:{...this.book,cadence:structuredClone(this.book.cadence),desk:structuredClone(this.book.desk),memory:structuredClone(this.book.memory),insights:structuredClone(this.book.insights),counter:{...this.book.counter},thermal:this.book.thermal.slice(),strategy:structuredClone(this.book.strategy),netHistory:this.book.netHistory.slice(),review:{...this.book.review},charges:{...this.book.charges},funding:this.book.funding.slice(),paths:this.book.paths.slice(),eco:this.book.eco.slice(),procedures:structuredClone(this.book.procedures),decisions:this.book.decisions.slice(),processes:this.book.processes.slice(),campaigns:this.book.campaigns.slice(),usage:{...this.book.usage},latent:this.book.latent.slice(),defs:this.book.defs.slice(),gaps:{...this.book.gaps},models:this.book.models.slice(),papers:this.book.papers.map(v=>({...v})),trials:this.book.trials.map(v=>({...v})),notes:this.book.notes.slice(),invalid:this.book.invalid.slice()},pending:structuredClone(this.pending),last:structuredClone(this.last)}
 }
 restore(buf){
  this.cursor10=buf.cursor10??null;this.fit10=buf.fit10?structuredClone(buf.fit10):null
  this.cold=buf.cold?.slice()||[];this.#tracerAudit=buf.tracerAudit||[];this.revision++;this.twin=twinSnapshot(buf.twin);this.budget=buf.budget;this.#sweeps=buf.sweeps.slice();this.#audits={...buf.audits};this.frames=buf.frames.slice();this.#shadow=buf.shadow.slice(-2);this.book={...blankBook(),...structuredClone(buf.book)};this.credit=buf.credit?{...buf.credit}:null;if(!this.credit)setCredits(this,{initial:Math.max(0,buf.budget-this.book.spent)},0,true);if(!buf.book.netHistory)this.book.netHistory=this.book.processes.slice();this.queue=buf.queue;this.waiting=buf.waiting;this.cacheDay=buf.cacheDay??-1;this.pending=structuredClone(buf.pending);this.last=structuredClone(buf.last)
  if(this.credit.mode==='free')this.budget=Infinity
  this.#branch=null
 }
 readings(i){return stampFeatures(sense(this.#world,i),this.book.latent,this.book.defs)}
 #frame(ids){return reframe(observeFrame(this.#world,ids),this.book.latent,this.book.defs)}
 #augment(){
  this.frames=this.frames.map(a=>reframe(a,this.book.latent,this.book.defs))
  this.#shadow=this.#shadow.map(a=>reframe(a,this.book.latent,this.book.defs))
 }
 #infer(){
  const w=this.#world,b=this.book
  check(this.#sweeps.length>=6,'至少需要六次空间测绘')
  const ranked=inferFields(this.#survey,this.#sweeps,w.W,w.H,w.instrument===2?targetedSurvey(w,this.#survey):null)
  const picked=ranked.filter(v=>v.field.quality>.085&&!b.latent.some(f=>f.k===v.field.k)).slice(0,Math.min(5,8-b.latent.length))
  for(const entry of picked){
   const v=entry.field
   v.id=b.latent.length+1;v.assay=assay(w,this.#survey,v)
   if(!w.limited&&entry===picked[0]&&this.budget-b.spent>=6){
    v.challenge=challengeField(w,this.#survey,v)
    if(v.challenge)this.charge(6)
   }
   this.#audits[v.id]=entry.audit()
   b.latent.push(v)
   b.notes.push({day:w.day,text:'构造 Ψ'+v.id+' · '+pretty(v.k)+'残差，调参区误差平方下降 '+pct(v.gain)})
  }
  b.lastScan=w.day
  if(picked.length)this.#augment()
  else b.notes.push({day:w.day,text:'空间筛查未找到满足门槛的新因子'})
  return picked.map(v=>v.field)
 }
 resample(){
  const w=this.#world
  cancelFit10(this,'主世界发生干预，取消冻结拟合');this.cacheDay=-1;this.revision++;w.record();this.frames[this.frames.length-1]=this.#frame(this.ids)
  this.#shadow[this.#shadow.length-1]=this.#frame(this.#hidden)
  this.twin=null;this.book.gaps={};if(this.pending){this.book.notes.push({day:w.day,k:this.pending.k,reason:'主世界干预，中止本轮验证'});this.pending=null}
  this.#branch=null
 }
 charge(n,key='experiment'){
  check(inRange(n,0,1e6)&&this.book.spent+n+(this.fit10?.reserve||0)<=this.budget,'科研资源不足，等待补给')
  this.book.spent+=n
  this.book.charges[key]=(this.book.charges[key]||0)+n
  if(this.credit.mode!=='free')this.credit.balance-=n
 }
 ranking(){
  if(this.cacheDay!==this.#world.day){this.queue=detect(this.frames,this.book.papers,this.book);this.cacheDay=this.#world.day}
  return this.queue
 }
 call(name,args={}){
  let refund
  try{
   verifyMessage(args);check(typeof name==='string'&&Object.hasOwn(toolSchema,name),'未知工具')
   check(args&&typeof args==='object'&&!Array.isArray(args)&&Object.keys(args).every(k=>toolSchema[name].includes(k)))
   const {i,radius=0,k,days=1,id,key,value}=args,w=this.#world
   if(toolSchema[name].includes('i'))check(inRange(i,0,w.N-1)&&!w.geo.water[i]&&publicCell(w,i),'需要西部公开区的陆地坐标')
   if(toolSchema[name].includes('k'))check(topics.includes(k))
   check(inRange(radius,0,3))
   const paper=id!=null?this.book.papers.find(v=>v.id===id):null
   if(toolSchema[name].includes('id'))check(paper,'未知理论')
   const fee=name==='run_program'?compileProgram(args.ops).cost:({install_gauge:18,derive_relation:0,thermal_probe:2,research_paths:2,group_test:24,blind_test:36,food_test:18,trace_exchange:12,investigate_balance:312,predict_column:8,check_equation:2,study_system:this.book.campaigns.length?22:182,column_test:160,discover_ast:14,probe_water:2*days+2,register_expression:6,define_variable:3,infer_field:w.instrument===2?70:35,fit_model:5,register_hypothesis:5,plan_research:6,create_experiment:2,simulate:2*days,observe_region:1+radius*radius})[name]??1
   check(inRange(days,1,name==='observe_history'?60:96))
   const before=this.book.spent,bk=this.book,balance=this.credit.balance,costs={...bk.charges},random=bk.randomCalls,seq=bk.seq
   if(this.fit10)check(!['plan_research','register_expression','register_hypothesis','define_variable','infer_field','study_system'].includes(name),'冻结拟合待提交，请等待或取消')
   if(name==='simulate')check(this.#branch&&this.#branch.edits.length&&this.#branch.a.day<=w.day,'上轮实验尚未到期或尚未干预')
   refund=()=>{bk.seq=seq;bk.spent=before;bk.charges=costs;bk.randomCalls=random;this.credit.balance=balance}
   this.charge(fee,name)
   let data
   switch(name){
    case 'install_gauge':{
     check(!this.book.cadence,'已存在测量计划或完成记录')
     const s=harmonics10(this.frames.slice(-160).map(f=>({t:f.day,y:f.global.tide})))
     scheduleMeter10(s);this.book.cadence=s;data=s;break
    }
    case 'get_gauge':data=this.book.cadence||null;break
    case 'derive_relation':data=deriveStudy10(this,w);break
    case 'recall':data=publicMemory10(this,k);break
    case 'thermal_probe':data=heatStudy(this,w,this.#survey);break
    case 'group_test':check(!w.limited,'仅限理想模式');data=groupTest(this,w);break
    case 'blind_test':{
     const index=hash(w.seed+(++this.book.randomCalls)),mode=['storage','leak','bias','sealed','delayed'][index%5]
     const rows=blindBench(hash(index+17),mode,w.instrument?.04:.001)
     data={day:w.day,...hiddenFit(rows)}
     this.book.blind=data;this.book.notes.push({day:w.day,text:'盲柱复核 · '+(data.memory?'发现回流型记忆，物理位置未定':'缺少回流型记忆证据')})
     break
    }
    case 'food_test':check(!w.limited,'有限模式不允许移除生物量');data=foodTest(this,w);break
    case 'run_program':data=assayProgram(w,args.ops,++this.book.randomCalls);break
    case 'get_methods':data={methods:this.book.procedures,paths:this.book.paths.slice(-1),ecology:this.book.eco.slice(-3)};break
    case 'research_paths':check(this.budget-this.book.spent-(this.fit10?.reserve||0)>=76,'剩余资源不足以预留复测');data=pathStudy(this,w,i);break
    case 'get_traces':data=this.book.chases||[];break
    case 'trace_exchange':{const audit=[];data=chase(this,w,i,audit);this.#tracerAudit=audit;break}
    case 'check_equation':{
     const keys=Object.keys(globalTarget(k)?globalObs(w):this.readings(this.ids[0]))
     data=this.inspect(args.ast,k).unit;break
    }
    case 'investigate_balance':{
     const b=this.book,noise=w.instrument*.008
     const samples=experimentBatch(w,52,6,0,noise)
     const p=deriveMechanism(samples,noise)
     p.day=w.day;p.version=(b.processes.at(-1)?.version||0)+1
     p.noise=noise
     const {version,day,law,partial,concealed,audit,accepted,net}=p
     b.netHistory.push({version,day,law,partial:{rmse:partial.rmse},concealed:{rmse:concealed?.rmse},audit,accepted,net:net?{edges:net.edges}:null})
     b.processes.push(p);b.chamber=samples
     b.notes.push({day:w.day,text:'双阀实验 #'+p.version+' · 留柱收支 RMSE '+p.law.rmse.toExponential(2)+(p.law.passed?' · '+p.net.edges.length+' 条有效交换边'+(p.accepted?'进入样方候选':'暂不迁移'):' · 暂缓采用')})
     if(p.violated)b.notes.push({day:w.day,text:'单库模型累计收支偏离 RMS '+fmt(p.audit.free.drift,3)+' mm，保留为经验对照'})
     data=p;break
    }
    case 'balance_readings':data=this.book.chamber||[];break
    case 'get_balance':data=this.book.processes.at(-1)||null;break
    case 'predict_column':{
     const h=this.book.processes.at(-1)
     check(h?.net&&inRange(args.run,0,51)&&Number.isFinite(value)&&value>=0&&value<=40,'先检验收支，指定柱号与单次补水量')
     const start=this.book.chamber.find(r=>r.run===args.run).before
     const schedule=Array.from({length:days},(_,j)=>({inlet:j?0:value,outlet:0}))
     data={keys:h.net.keys,unit:'mm',version:h.version,path:chamberRoll(h,start,schedule,'network')};break
    }
    case 'study_system':data=inquiry(this,w);break
    case 'get_system':data=this.book.campaigns.at(-1)||null;break
    case 'column_test':data={sealed:columnReadings(w),open:columnReadings(w,false)};break
    case 'discover_ast':check(twinKeys.includes(k)&&this.frames.length>=12);data=beamLaw(this.frames,k);break
    case 'probe_water':check(Number.isFinite(value)&&value>0&&value<=30&&days<=16);data=pulse(w,i,value,days);break
    case 'dose_series':check(!w.limited,'有限模式请使用补水脉冲');data=doseSeries(w,this,i,key,k,days);break
    case 'forecast_patch':launchTwin(w,this,i,days);data={day:w.day,days,records:this.twin.seed.records};break
    case 'read_forecast':{
     const t=this.twin
     check(t&&days<=t.main.length&&twinKeys.includes(k),'该时距或目标没有冻结轨迹')
     data={origin:t.seed.day,k,days,ids:t.seed.ids,prediction:Array.from(t.main[days-1][k]),alternative:Array.from(t.alternate[days-1][k])};break
    }
    case 'get_forecasts':data=this.book.models.slice(-8);break
    case 'get_unknowns':data=this.book.papers.filter(p=>p.stale||p.status!=='支持').map(p=>({id:p.id,k:p.k,status:p.status,deps:p.deps,stale:p.stale}));break
    case 'get_fields':data={latent:this.book.latent,defs:this.book.defs};break
    case 'get_trials':data=this.book.trials.filter(t=>publicCell(w,t.i)&&!t.spectator&&t.history&&t.start+t.history.length<=w.day).slice(-12);break
    case 'infer_field':data=this.#infer();break
    case 'register_expression':
    case 'define_variable':{
     const keys=Object.keys(globalTarget(k)?globalObs(w):this.readings(this.ids[0]))
     const {cost,unit}=this.inspect(args.ast,k)
     if(name==='define_variable'){
      check(this.book.defs.length<12,'衍生量已达上限')
      const d={name:'D'+(this.book.defs.length+1),ast:cloneData(args.ast),cost,unit}
      this.book.defs.push(d);this.#augment();data=d
     }else data=this.register(k,{ast:cloneData(args.ast),cost})
     break
    }
    case 'observe_region':data=w.disk(i,radius).filter(j=>!w.geo.water[j]&&publicCell(w,j)).map(j=>({i:j,x:this.readings(j)}));break
    case 'observe_history':data={ids:this.ids,frames:this.frames.slice(-days)};break
    case 'detect_anomalies':data=this.ranking();break
    case 'search_knowledge':data=this.book.papers.slice(-18).map(({example,points,hold,...e})=>e);break
    case 'fit_model':data=learn(this.frames,k,this.book.papers,null,this.book.methods);break
    case 'register_hypothesis':{
     const {factor,slope,intercept}=args
     check(typeof factor==="string"&&Object.hasOwn(globalTarget(k)?globalObs(w):sense(w,this.ids[0]),factor)&&[slope,intercept].every(v=>Number.isFinite(v)&&Math.abs(v)<=1000))
     checkEquation(factor,k,[])
    check(!dimension(k).affine||slope===1,'摄氏线性模型只允许温差平移')
    data=this.register(k,{factor,slope,intercept});break
    }
    case 'plan_research':data=this.register(k);break
    case 'evaluate_hypothesis':data={metric:paper.public,status:paper.status};break
    case 'predict':{
     const frame=this.frames.at(-2),index=this.ids.indexOf(i)
     data=predict(paper.model,globalTarget(paper.k)?withHistory(globalObs(w),frame?.global):{...withHistory(this.readings(i),frame?.local[index]),regional:withHistory(globalObs(w),frame?.global)});break
    }
    case 'create_experiment':check(!w.limited,'有限模式不能复制世界');this.#branch=new Branches(w,i,k);data=this.#branch.read();break
    case 'intervene':check(!w.limited,'有限模式请使用补水脉冲');check(controls.includes(key)&&Number.isFinite(value)&&value>=0&&value<=1);check(this.#branch,'请先分叉')
     check(this.#branch.b.disk(this.#branch.i,radius).every(j=>publicCell(w,j)),'超出公开区域')
     this.#branch.intervene(key,value,radius);data=this.#branch.read();break
    case 'simulate':check(this.#branch,'请先分叉');check(this.#branch.edits.length,'请先施加干预');this.#branch.simulate(days);data={release:this.#branch.a.day}
     if(this.#branch.detail&&this.book.trials.includes(this.#branch.detail))Object.assign(this.#branch.detail,cloneData(this.#branch.receipt()))
     else{this.logTrial(this.#branch.receipt());this.#branch.detail=this.book.trials.at(-1)}
     break
    case 'measure':check(this.#branch&&this.#branch.a.day<=w.day,'对照观测尚未到期');data=this.#branch.read();break
   }
   if(['install_gauge','thermal_probe','group_test','blind_test','research_paths','food_test','run_program','trace_exchange','investigate_balance','study_system','register_expression','define_variable','register_hypothesis','plan_research','infer_field','create_experiment','intervene','simulate','forecast_patch','dose_series'].includes(name))this.revision++
   this.book.usage.calls++;prune(this,w)
   return {ok:true,data:cloneData(data),cost:this.book.spent-before,remaining:this.credit.mode==='free'?null:this.credit.balance}
  }catch(e){refund?.();return {ok:false,error:e.message,remaining:this.credit.mode==='free'?null:this.credit.balance}}
 }
 logTrial(t){this.book.trials.push(cloneData(t))}
 dispatch(name,args){const result=this.call(name,args);if(!result.ok)throw Error(result.error);return result.data}
 inspect(ast,k){
  const rows=globalTarget(k)?this.frames.slice(-20).map(f=>f.global):this.frames.slice(-6).flatMap(f=>f.local)
  return admit(ast,Object.keys(rows.at(-1)),this.book.defs,rows,k)
 }
 plan(defer=false){
  const b=this.book,w=this.#world
  if(this.fit10||this.pending||this.frames.length<10)return null
  const room=()=>this.budget-b.spent
  if(room()<13){this.waiting=true;return null}
  this.waiting=false
  if(!(this.agent instanceof SymbolicScientist))return this.agent.plan(this.dispatch.bind(this))
  this.ranking()
  const choices=agenda(this).filter(q=>!w.limited||!['group_test','food_test'].includes(q.name))
  const study=choices.find(q=>q.cost+13<=room()&&q.score>.82)
  if(study){
   const result=this.call(study.name,study.args)
   b.review[study.name]=study
   if(!result.ok)b.notes.push({day:w.day,text:result.error})
  }
  const ranked=chooseInquiry10(b,this.dispatch('detect_anomalies',{}),w.day)
  b.decisions.push({day:w.day,selected:study?.name,k:ranked[0]?.k,choices})
  if(!ranked.length||room()<12)return null
  if(defer)return reserveFit10(this,ranked[0].k,ranked[0].parent)
  return this.dispatch('plan_research',{k:ranked[0].k})
 }
 register(k,manual=null,frozen=null){
  const w=this.#world,b=this.book
  check(!this.pending,'已有进行中的验证')
  check(this.frames.length>=10,'请先累积至少 10 天观测')
  if(manual?.ast!=null)this.inspect(manual.ast,k)
  const h=frozen||(manual?learn(this.frames,k,b.papers,manual,b.methods):solveFit10(fitPayload10(this,k)))
  const law=b.campaigns.at(-1)?.law
  if(!frozen&&!manual&&law?.k===k&&law.metric.skill>.05&&law.strict){
   const trial={ast:law.ast,terms:[],binary:false,cost:validateExpr(law.ast,Object.keys(withHistory(this.frames[0].local[0]))),weight:null}
   const rows=toRows(this.frames.slice(-22),k).slice(-5*this.ids.length)
   trial.err=mean(losses(trial,rows))
   if(trial.err<mean(losses(h.models[0],rows))*.89){h.models.unshift(trial);h.ablated=null}
  }
  const m=h.models[0]
  const candidate=this.ranking().find(q=>q.k===k)
  const e={id:++b.seq,k,recall:h.recall,day:w.day,first:h.first,n:h.n,used:h.used,level:h.level,model:m,withoutRefs:h.ablated,models:h.models.slice(1,4),
   reason:manual?'人工登记':candidate?.reason||'手动指定课题',deps:refIds(m),priority:candidate?{score:candidate.score,stalls:candidate.stalls,gap:candidate.gap,links:candidate.links}:null,
   scope:globalTarget(k)?'公开区序列':'西部站点',status:'前瞻中',steps:0,publicRows:[],holdRows:[],phase:'预测已冻结'}
  if(!globalTarget(k)&&!manual&&!w.limited){
   const action=proposal(h,this.frames.at(-1),this.frames.at(-2),this.ids,b.trials.filter(t=>!t.spectator&&publicCell(w,t.i)&&t.start+(t.history?.length||0)<=w.day),b.defs)
   this.charge(6)
   const {z,p}=tile10(w,action.i),branch=new Branches(z,p,k)
   branch.intervene(action.key,action.value,0)
   const prev=this.frames.at(-2).local[this.ids.indexOf(action.i)]
   const pair=[branch.a,branch.b].map(u=>({...withHistory(stampFeatures({...sense(u,p),x:action.i%w.W,y:Math.floor(action.i/w.W)},b.latent,b.defs),prev),regional:withHistory(globalObs(u),this.frames.at(-2).global)}))
   branch.simulate(3)
   e.test={...branch.receipt(),...action,domain:'fixed-sky-5x5'};e.test.error=Math.abs(action.forecast-e.test.history[0].diff)
   e.test.training=pair.map((x,j)=>({x,y:e.test.history[0][j?'b':'a']}))
   e.test.failed=e.test.error>Math.max(.0001,2*Math.sqrt(m.err))&&e.test.error>Math.abs(e.test.history[0].diff)*.4
   this.logTrial(e.test);this.last=e.test
  }
  if(h.recall){
   const mem=memory10(b)
   if(h.recall.used){mem.uses++;e.deps=[...new Set([...e.deps,h.recall.origin])]}
   mem.latest=[...mem.latest.slice(-11),{...h.recall,id:e.id}]
  }
  if(m.period)e.future=Array.from({length:5},(_,j)=>predict(m,{day:w.day+j}))
  this.pending=e
  return {id:e.id,k,model:m,reason:e.reason,test:e.test?{key:e.test.key,release:w.day+3}:null}
 }
 step(){this.advance10().next()}
 async stepAsync(cpu){
  const it=this.advance10(true)
  await it.next().value.stepAsync(cpu)
  it.next()
 }
 *advance10(defer=false){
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
  if(defer)yield w
  else w.step()
  refill(this,w.day);dayMeter10(w,this.book);advanceTwin(w,this);this.book.totalSteps++
  frames.push(this.#frame(this.ids));shadow.push(this.#frame(this.#hidden))
  if(w.day%2===0){
   this.#sweeps.push(sweep(w,this.#survey))
   if(this.#sweeps.length>14)this.#sweeps.shift()
  }
  if(shadow.length>2)shadow.shift()
  prune(this,w)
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
  question10(this,e)
  delete e.publicRows;delete e.holdRows;delete e.phase
  applyBook(b,e);prune(this,this.#world);if(b.gaps[e.k])b.gaps[e.k]*=.35;this.pending=null
 }
}
