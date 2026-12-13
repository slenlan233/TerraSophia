'use strict'
// JSON-only expression grammar. No lookup outside the measurement schema.
const operations={gain:3,add:2,sub:2,mul:2,div:2,min:2,max:2,gt:2,and:2,or:2,if:3,abs:1,neg:1,sin:1,cos:1,sqrt:1,log1p:1}
function validateExpr(ast,keys){
 let cost=0
 function visit(t,d){
  check(++cost<=56&&d<=8,'超出表达式深度或节点预算')
  if(typeof t==='number'){check(Number.isFinite(t)&&Math.abs(t)<=1e4);return}
  if(typeof t==='string'){check(keys.includes(t),'仪器不提供变量 '+t.slice(0,24));return}
  check(Array.isArray(t)&&typeof t[0]==='string'&&Object.hasOwn(operations,t[0])&&t.length===operations[t[0]]+1,'非法算子或参数个数')
  if(t[0]==='gain')check(typeof t[1]==='number'&&typeof t[3]==='string','增益需要数值与目标单位')
  for(let j=1;j<t.length;j++)visit(t[j],d+1)
 }
 visit(ast,0);return cost
}
function expr(t,x){
 if(typeof t==='number')return t
 if(typeof t==='string')return Object.hasOwn(x,t)&&Number.isFinite(x[t])?x[t]:0
 const a=expr(t[1],x),b=t.length>2?expr(t[2],x):0
 let v
 switch(t[0]){
  case 'add':v=a+b;break
  case 'sub':v=a-b;break
  case 'gain':case 'mul':v=a*b;break
  case 'div':v=Math.abs(b)<1e-7?0:a/b;break
  case 'min':v=Math.min(a,b);break
  case 'max':v=Math.max(a,b);break
  case 'gt':v=+(a>b);break
  case 'if':v=a>0?b:expr(t[3],x);break
  case 'and':v=+(a>0&&b>0);break
  case 'or':v=+(a>0||b>0);break
  case 'abs':v=Math.abs(a);break
  case 'neg':v=-a;break
  case 'sin':v=Math.sin(a);break
  case 'cos':v=Math.cos(a);break
  case 'sqrt':v=Math.sqrt(Math.max(0,a));break
  case 'log1p':v=Math.log1p(Math.max(0,a));break
  default:throw Error('未知算子')
 }
 return clamp(v,-1e6,1e6)
}
function renderExpr(t){return Array.isArray(t)?t[0]+'('+t.slice(1).map(renderExpr).join(', ')+')':typeof t==='number'?String(t):pretty(t)}
function verifyMessage(args){
 let count=0
 function checkItem(x,depth){
  check(++count<160&&depth<13,'消息超出限制')
  if(typeof x==='number')return check(Number.isFinite(x))
  if(typeof x==='string')return check(x.length<=72)
  check(x!==null&&typeof x==='object'&&(Array.isArray(x)||Object.getPrototypeOf(x)===Object.prototype))
  const keys=Object.keys(x)
  check(keys.length<=20)
  for(const k of keys){check(k.length<40&&!['__proto__','constructor','prototype'].includes(k));checkItem(x[k],depth+1)}
 }
 checkItem(args,0)
}
function stampFeatures(row,fields,defs){
 const x=attachFields({...row},fields)
 for(const d of defs)x[d.name]=expr(d.ast,x)
 return x
}
function reframe(f,fields,defs){return {...f,local:f.local.map(x=>stampFeatures(x,fields,defs))}}
function invalidation(papers,id){
 const affected=new Set([id])
 for(let changed=true;changed;){
  changed=false
  for(const e of papers)if(!affected.has(e.id)&&e.deps.some(j=>affected.has(j))){affected.add(e.id);changed=true}
 }
 for(const e of papers)if(affected.has(e.id))e.stale=true
 return [...affected]
}
// An adapter may return a decision or a Promise. Only the host can commit a proposal.
class ResearchSession{
 #obs
 #job=null
 constructor(obs){this.#obs=obs;this.state='idle';this.serial=0}
 pause(){if(this.#job){this.state='paused';this.#job.abort()}}
 cancel(){this.state='cancelled';this.serial++;this.#job?.abort();this.#job=null}
 async resume(){check(this.state==='paused'&&this.last);return this.run(...this.last)}
 async run(policy,{timeout=6000,retries=1}={}){
  check(inRange(timeout,5,60000)&&inRange(retries,0,3)&&!this.#job)
  const lab=this.#obs,start=performance.now(),version=++this.serial,revision=lab.revision,day=lab.frames.at(-1).day
  this.last=[policy,{timeout,retries}];this.state='running'
  try{
   for(let j=0;j<=retries;j++){
    const ctrl=this.#job=new AbortController()
    const timer=setTimeout(()=>ctrl.abort(),timeout)
    const hook=(name,args={})=>{
     check(!ctrl.signal.aborted&&version===this.serial&&revision===lab.revision&&lab.frames.at(-1).day===day,'请求已过期')
     check(['recall','get_gauge','get_methods','get_traces','check_equation','get_balance','balance_readings','predict_column','get_system','discover_ast','observe_region','observe_history','detect_anomalies','measure','fit_model','predict','search_knowledge','get_trials','read_forecast','get_forecasts','get_unknowns','get_fields','evaluate_hypothesis'].includes(name),'计划阶段只允许只读工具')
     return lab.call(name,args)
    }
    let decision
    try{
     const stop=new Promise((_,reject)=>ctrl.signal.addEventListener('abort',()=>reject(Error(this.state==='running'?'timeout':this.state)),{once:true}))
     decision=await Promise.race([Promise.resolve().then(()=>policy(hook,ctrl.signal)),stop])
     check(!ctrl.signal.aborted&&version===this.serial&&revision===lab.revision&&day===lab.frames.at(-1).day,'请求已过期')
    }catch(e){
     if(j===retries||this.state!=='running'||version!==this.serial)throw e
     continue
    }finally{clearTimeout(timer);ctrl.abort()}
    verifyMessage(decision)
    check(['group_test','blind_test','run_program','research_paths','food_test','trace_exchange','investigate_balance','study_system','probe_water','column_test','plan_research','register_expression','register_hypothesis','define_variable','infer_field','forecast_patch','dose_series','create_experiment','intervene','simulate'].includes(decision.name))
    const out=lab.call(decision.name,decision.args||{})
    this.state=out.ok?'done':'failed';return out
   }
  }catch(e){if(version===this.serial&&revision===lab.revision&&this.state==='running')this.state='failed';throw e}
  finally{if(version===this.serial)this.#job=null;lab.book.usage.policyMs+=performance.now()-start}
 }
}

// Host binds each transport to its own policy session. Parse serialized values before any access.
function jsonTool(lab,message){
 let id=null
 try{
  check(typeof message==='string'&&message.length<=8192,'请求必须是 8192 字符内的 JSON')
  const req=JSON.parse(message)
  verifyMessage(req)
  check(req.v===1&&inRange(req.id,0,2147483647)&&Object.keys(req).every(k=>['v','id','name','args'].includes(k)),'协议版本或请求格式错误')
  id=req.id
  return JSON.stringify({v:1,id,...lab.call(req.name,req.args)})
 }catch(e){return JSON.stringify({v:1,id,ok:false,error:e instanceof SyntaxError?'无效 JSON':e.message})}
}

// Explicit gain c*x in units of a difference of target. Validate on public measurements only.
function admit(ast,keys,defs,rows,target){
 const cost=validateExpr(ast,keys),table={}
 for(const d of defs)table[d.name]=dimension(d.ast,table)
 const unit=target?checkEquation(ast,target,defs):dimension(ast,table)
 function screen(t,x){
  if(!Array.isArray(t))return
  for(let j=1;j<t.length;j++)screen(t[j],x)
  const a=expr(t[1],x)
  if(t[0]==='div')check(Math.abs(expr(t[2],x))>=1e-7,'分母接近零')
  if(t[0]==='sqrt'||t[0]==='log1p')check(a>=0,'超出非负定义域')
  check(Math.abs(expr(t,x))<1e6,'计算超过幅度限制')
 }
 for(const x of rows)screen(ast,x)
 return {cost,unit}
}
