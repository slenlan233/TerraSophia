'use strict'
const workerSource=document.currentScript.textContent.split('// END SCIENCE ENGINE')[0]
const url9=URL.createObjectURL(new Blob([workerSource+'\n})();'],{type:'text/javascript'}))
let host,serial=0,epoch=0,stopAt=0,stepping=false,runToken=0,detail='',lastDraw=0
const waiting=new Map(),perf9={fps:null,long:0,times:[],refresh:0},lastPanes=new Map()
let ticks9=0,tick9=performance.now()
function count9(t){
 ticks9++
 if(t-tick9>1000){
  perf9.fps=round(1000*ticks9/(t-tick9));tick9=t;ticks9=0
  if(w&&tab===11)renderPerf()
 }
 requestAnimationFrame(count9)
}
requestAnimationFrame(count9)
try{new PerformanceObserver(l=>perf9.long+=l.getEntries().length).observe({type:'longtask'})}catch{perf9.long=null}
const freeLabel=()=>obs.credit.mode==='free'?'自由探索':obs.credit.balance+' 可用'
function runningLabel(){
 if(!w)return
 $('runState').textContent='D'+w.day+'  ·  '+(runMode?({play:'仅演化与观测',auto:'日期冻结 · 科研',both:'演化 + 科研',round:'一轮验证'})[runMode]:stepping?'完成本步后暂停':'已暂停')
 $('workState').textContent=detail||studyWait10||(perf9.fit?'冻结 D'+perf9.fit.cutoff+' · '+pretty(perf9.fit.k)+' · '+(perf9.fit.done?'等待提交':'拟合中')+' / D'+perf9.fit.due:obs.waiting?'经费不足，继续观测':obs.pending?'#'+obs.pending.id+' '+pretty(obs.pending.k)+' · 前瞻 '+obs.pending.steps+'/5':'等待选题')
 $('wallet').textContent=freeLabel()+'  /  已用 '+obs.book.spent
}
function viewPacket(p){
 const s=p.science,b=s.book,world=p.world,full=p.full
 if(full){
  perf9.window=[];perf9.previous=null
  w=Object.create(World.prototype);obs={book:{papers:[],paths:[]},readings(i){return stampFeatures(sense(w,i),this.book.latent,this.book.defs)}}
  branch=null;lastPanes.clear();pastStamp=null;textureKey=null;perf9.times=[]
 }else{
  const hist=w.history
  hist.push(...world.history)
  if(hist.length>60){hist.shift();if(archiveFrame>0)archiveFrame--}
  world.history=hist
  const series=w.series
  if(series.at(-1)?.day===world.day)series.pop()
  series.push(...world.series);if(series.length>730)series.shift()
  world.series=series
 }
 Object.assign(w,world);delete s.book
 w.animalIndex10=new Map()
 for(const a of w.animals){if(!w.animalIndex10.has(a.i))w.animalIndex10.set(a.i,[]);w.animalIndex10.get(a.i).push(a.kind)}
 for(const [k,v] of Object.entries(w.point))if(!w.a[k])w.a[k]={[w.selected]:v}
 if(w.selected!==sel&&!full)requestPoint()

 if(b.papers){
  const stale=new Set(b.stale)
  if(!full)b.papers=obs.book.papers.concat(b.papers).slice(-archiveLimits.papers)
  for(const v of b.papers)v.stale=stale.has(v.id)
 }
 if(!full&&b.processes)b.processes=obs.book.processes.concat(b.processes).slice(-archiveLimits.netHistory)
 if(!full&&b.paths)b.paths=obs.book.paths.concat(b.paths).slice(-archiveLimits.paths)
 Object.assign(obs.book,b);Object.assign(obs,s)
 if(p.update){
  const t=obs.twin,x=p.update
  t.first=x.first;t.actual=x.actual
  if(x.n>t.history.length)t.history.push(x.last)
 }
 Object.assign(perf9,p.perf);showHealth()
 if(p.perf.task==='step'){
  perf9.times.push(performance.now());if(perf9.times.length>40)perf9.times.shift()
  perf9.step=p.result.ms
 }
 if(full){
  sel=p.perf.task==='undo'?sel:p.result
  if(p.perf.task!=='undo')setup()
  syncCredit();fillSafety()
 }
 if(p.perf.task==='fork'||p.perf.task==='advance'){
  const r=p.result;branch={...r,receipt:()=>r,read:()=>r.reading}
 }
 if(p.perf.task==='edit'){branch=null;textureKey=null}
 if(p.perf.task==='credit')syncCredit()
 if(full||p.perf.task!=='step'||performance.now()-lastDraw>90||!runMode)refresh()
 else runningLabel()
}
function command9(op,args={}){
 const id=++serial
 return new Promise((resolve,reject)=>{
  if(op==='init'||op==='credit'){
   args.backend=$('cpuMode10').value
   const available=Math.min(8,Math.max(0,(navigator.hardwareConcurrency||4)-2))
   args.threads=[8,6,4,2,0].find(n=>n<=available&&n<=args.threads)
  }
  if((op==='init'||op==='credit')&&![0,2,4,6,8].includes(args.threads)){reject(Error('无效并行度'));return}
  if(!host||host.failed){reject(Error('后台已停止，请刷新再恢复'));return}
  if(waiting.size>=4){reject(Error('任务队列已满'));return}
  waiting.set(id,{resolve,reject,op,start:performance.now()})
  host.pulse?.postMessage({id})
  const view={sel,layer:$('layer').value,focus:[...highlight10]}
  if((op==='credit'||op==='init')&&host.team?.length!==(args.threads?args.threads+1:0)){
   const ports=[],team=[]
   for(let j=0;j<(args.threads?args.threads+1:0);j++){
    const ch=new MessageChannel(),worker=new Worker(url9)
    team.push(worker);ports.push(ch.port1)
    worker.postMessage({op:'connect',port:ch.port2},[ch.port2])
   }
   const old=host.team||[]
   host.team=team
   const item=waiting.get(id)
   const owner=host
   item.resolve=x=>{old.forEach(w=>w.terminate());resolve(x)}
   item.reject=e=>{team.forEach(w=>w.terminate());owner.team=old;reject(e)}
   host.postMessage({op,id,view,...args,ports},ports);return
  }
  host.postMessage({op,id,view,...args})
 })
}
function listen(worker){
 const url=URL.createObjectURL(new Blob(['('+pulseMonitor10.toString()+')()'],{type:'text/javascript'}))
 try{
  const ch=new MessageChannel(),monitor=worker.pulse=new Worker(url)
  monitor.onmessage=({data:p})=>{
   if(worker!==host||worker.failed||!waiting.has(p.id))return
   if(p.stop)haltHost10(worker,p.reason)
   else warning10(p.reason)
  }
  monitor.onerror=()=>haltHost10(worker,'独立看门狗不可用')
  monitor.postMessage({port:ch.port1},[ch.port1])
  worker.postMessage({op:'pulse',port:ch.port2},[ch.port2])
 }finally{URL.revokeObjectURL(url)}
  worker.onerror=e=>haltHost10(worker,e.message||'后台工作线程异常')
 worker.onmessage=({data:p})=>{
  if(worker!==host)return
  worker.beat=performance.now()
  if(p.beat!=null)return
  if(p.perf?.analyst&&worker.team?.length>p.perf.workers-1&&!Array.from(waiting.values()).some(x=>x.op==='credit')){
   const n=p.perf.workers-2
   worker.team.splice(n,worker.team.length-n-1).forEach(t=>t.terminate())
   $('threads').value=String(n)
  }
  if(p.perf?.workers===1&&worker.team?.length&&!Array.from(waiting.values()).some(x=>x.op==='credit')){
   for(const extra of worker.team)extra.terminate()
   worker.team=[];$('threads').value='0'
  }
  if(p.health){perf9.health=p.health;showHealth()}
  if(p.stage){detail=p.stage+' · '+p.j+' / '+p.n;$('stageName').textContent=detail;runningLabel();return}
  const entry=waiting.get(p.id);if(!entry)return
  worker.pulse?.postMessage({id:p.id,done:true})
  waiting.delete(p.id);detail=''
  if(p.error){entry.reject(Error(p.error));return}
  try{
   const got=performance.now()
   if(p.world)viewPacket(p)
   if(entry.op==='step'&&p.result?.stage){
    const s=p.result.stage,end=performance.now(),prev=perf9.previous
    if(prev!=null){
     const wall=end-prev,queue=got-entry.start-s.worker,ui=end-got,gap=entry.start-prev
     const rows=perf9.window??=[]
     rows.push({...s,wall,queue,ui,gap,ms:p.result.ms,unassigned:wall-queue-ui-gap-s.plan-s.barrier-s.checkpoint-s.protect-s.mirror-p.result.ms})
     if(rows.length>60)rows.shift()
    }
    perf9.previous=end
   }
   entry.resolve(p.result)
  }catch(e){console.error(e);entry.reject(e)}
 }
}
function toolCall(name,args={}){return command9('tool',{name,args})}
let auxiliaryActive=false
async function auxiliary(op,args){
 check(!auxiliaryActive,'已有独立评估在运行')
 const version=epoch,u=new Worker(url9)
 auxiliaryActive=true
 let alarm
 try{
  return await new Promise((ok,no)=>{
   alarm=setTimeout(()=>no(Error('独立评估超时，已结束此分支')),90000)
   u.onmessage=e=>e.data.error||version!==epoch?no(Error(e.data.error||'世界已变更')):ok(e.data.result)
   u.onerror=e=>no(Error(e.message));u.postMessage({op,args,id:1})
  })
 }finally{clearTimeout(alarm);u.terminate();auxiliaryActive=false}
}
function picker(id,rows,key){
 const el=$(id),old=el.value
 const stamp=rows.length+'-'+rows.at(-1)?.[key]+'-'+rows.at(-1)?.day
 if(el.dataset.stamp===stamp)return
 el.dataset.stamp=stamp
 el.innerHTML='<option value="">跟踪最新</option>'+rows.slice().reverse().map(x=>'<option value="'+x[key]+'">#'+x[key]+'　D'+x.day+'</option>').join('')
 if(old&&rows.some(v=>v[key]===+old))el.value=old
}
const taskLabel={install_gauge:'混叠复核',derive_relation:'守恒消元',thermal_probe:"换向量热",blind_test:"回流记忆",group_test:"群落干预",investigate_balance:'开放收支',research_paths:'路径辨识',forecast_patch:'理论推演',study_system:'概念归纳',infer_field:'潜在场',food_test:'生态扰动'}
function methodFeedback10(m){
 const f=m.design.trained
 return '<div class="lead"><b>'+({hourly:'弱信号校核 · 逐时',sentinel:'弱信号校核 · 自选窗口',fixed24:'固定逐时对照',adaptive:'先试测再选择测量窗口'})[m.policy]+'</b>'+
 line('既往独立复测 / 本轮留测',f.n+' / 4')+
 (m.design.cross||[]).map(t=>line('二小时整段与分段差异 · '+t.l+'h',fmt(t.excess,6)+' mm 超出噪声带')).join('')+(m.design.robust?line('近零风险量 / 对角线收支校正',fmt(sum(m.design.weak),5)+' / '+m.design.corrected)+line('逐时代价 / 实际窗口代价',fmt(m.design.uniformLoss,5)+' / '+fmt(m.design.loss,5)):'')+line('路径混叠 / 测量噪声权重',fmt(f.a,3)+' / '+fmt(f.b,3))+
 line('继承的实验记录',f.parents.length?f.parents.map(i=>'#'+i).join(' '):'无')+
 '<small>先取得 4 个不重叠的逐时测量。每段留下一个独立的复测样本，更新下一轮代价权重。复测只能检验小时响应。</small></div>'
}
function renderMethods(){
 const b=obs.book,days=b.decisions,last=days.at(-1)
 renderInsight10()
 $('agenda').innerHTML=last?'<div class="lead"><small>D'+last.day+'　策略选择 · 公开测量</small><h3>'+ (taskLabel[last.selected]||'保留预算，检验次日模型')+'</h3>'+last.choices.slice(0,4).map(q=>line(taskLabel[q.name],fmt(q.score,2)+' 分 · 预留 '+q.cost)).join('')+'<small>结合环境变化、预测偏差、证据时效及成本。分数超过 0.82 且可支付才追加专项实验。</small></div>':'等待公开站积累观测'
 const h=b.blind
 $('blindResult').innerHTML=h?'<div class="lead"><b>D'+h.day+'　'+(h.memory?'支持回流型记忆':'尚无回流证据')+'</b><small>累计缺口 X 可以来自隐藏储库，也可能是延迟边界。仅凭读数无法区分。</small></div>'+h.candidates.map(v=>line((v.keys.join(' + ')||'常偏差')+'　复核 RMSE',fmt(v.test,5))).join(''):''
 picker('methodVersion',b.paths,'id')
 const m=b.paths.find(x=>x.id===+$('methodVersion').value)||b.paths.at(-1)
 if(!m){$('pathView').innerHTML='<small>暂无分时测量。选中西部站点可在独立湿柱上启动。</small>';return}
 const names={sample:'取样',advance:'推进',label:'重标记',measure:'精度',mean:'均值',median:'中位数',repeat:'重复'}
 const html=(m.pick?line('执行策略 / 决策树',m.pick.policy+' → '+m.policy)+line('相对留测误差 / 效用',pct(m.loss)+' / '+fmt(m.utility,3))+m.trace.map(v=>line('试测分歧与分支阈值',fmt(v.gap,3)+' / '+v.threshold)).join('')+m.pick.options.map(v=>line(v.policy+' · 过去 '+v.n+' 次',fmt(v.score,3))).join(''):'')+(m.design?line(m.design.kind==='sequential'?'四组试测 · 每小时混叠风险':m.design.kind==='operator'?'历史复测推演 · 两个半天的路径偏差':'双窗试测 · 前 / 后半日分歧',m.design.risks.map(x=>fmt(x,3)).join(' / '))+line('动态规划 · 评估转移数',m.design.tried)+line('误差代理 / 次优预算',fmt(m.design.loss,4)+' / '+fmt(m.design.runner,4)):'')+m.programs.map(v=>'<p>'+v.map(([op,n])=>names[op]+(n??'')).join(' → ')+'</p>').join('')
 $('pathView').innerHTML='<h3>收支 '+(m.parent?'#'+m.parent:'未测')+' → 路径 #'+m.id+' · '+(m.inherited?'复用方法 #'+m.inherited:'现场搜索')+'</h3>'+
 stats([[m.windows.length,'测量区间'],[m.total??m.cost+4*m.windows.length,'含复测成本'],[fmt(m.repeatError,5),'留测 RMSE / mm']])+
 '<div class="timeline9">'+m.windows.map(([l,r])=>'<span style="flex:'+(r-l)+'" title="'+l+' – '+r+' h">'+l+'</span>').join('')+'</div><small>0 至 24 小时 · 每段起点重新标记</small>'+
 '<details><summary>执行程序及内部推演</summary>'+html+m.decisions.map(v=>line(v.lo+'–'+v.hi+' h → '+v.m+' h',fmt(v.gain,3)+' 估值 · 实测差 '+fmt(v.difference,3))).join('')+'</details>'+
 (m.design?.kind==='sequential'?methodFeedback10(m):'')+(m.design?.kind==='operator'?'<div class="lead"><b>内部实验 · 方法 #'+m.design.id+'</b><small>用历史逐时复测推演保留与重置标记的分歧，按总误差代理选择时段。此处是理论估计。</small>'+line('预计路径偏差',fmt(m.design.bias,5)+' mm')+line('仪器噪声项',fmt(m.design.noise,5)+' mm')+'</div>':'')+networkSVG(nodes8,m.links)+'<small>七色独立标记的区间转移量之和，单位 mm。使用独立一小时复测估计局部平均通量误差。</small><h3>可辨识性 · 中转解释仍相容</h3>'+
 (m.ambiguity.map(v=>line([v.i,v.j,v.k].map(j=>nodes8[m.keys[j]][2]).join(' → '),fmt(v.via,5)+' mm')).join('')||'<small>未检出超过噪声的二跳项，仍不能断言路径唯一。</small>')+
 '<small>以两次半强度交换估计潜在中转，未取得直接通量真值。</small><h3>方法记录</h3>'+b.procedures.slice(-8).reverse().map(x=>line('D'+x.day+' · #'+x.id+'　'+x.windows.length+' 段',x.utility>0?'候选复用 '+fmt(x.utility,4):'暂缓复用')).join('')
}
function renderFood(){
 const f=w.food
 const keys=['g','herb','annual','seedBank','pollinator','alpine','legume','sedge','reed','riparian','hare','vole','deer','boar','broad','fox','wolf','soilC','shrub','pine','algae','grazer','fish','fungus','anaerobe','pike']
 if(w.diverse)keys.push(...guildPlants10.map(p=>p.key),...Object.keys(guildAnimals10))
 const nodes=Object.fromEntries(keys.map((k,j)=>[k,[50+102*(j%5),29+66*Math.floor(j/5),({alpine:'高寒草',annual:'一年草',seedBank:'种子',riparian:'河岸木',broad:'常绿树',pollinator:'传粉者',pike:'捕食鱼',fish:'小鱼',grazer:'浮游类',anaerobe:'厌氧群',soilC:'有机碳',g:'牧草',f:'乔木',pine:'针叶树',shrub:'灌木',reed:'芦苇',legume:'豆科',fungus:'真菌',sedge:'莎草',herb:'草花',algae:'藻类'})[k]||pretty(k)]]))
 nodes.f=w.diverse?[50+102*(keys.length%5),29+66*Math.floor(keys.length/5),'乔木']:[154,359,'乔木']
 const links=Object.entries(f?.flows||{}).map(([key,value])=>{const [from,to]=key.split('>');return {from,to,value}})
 $('foodTruth').innerHTML='<small>自然实账 · D'+w.day+'　全图均值 g C/m²/d</small>'+networkSVG(nodes,links)+
 '<details><summary>实际转移量与各库存量</summary>'+links.map(v=>line(nodes[v.from][2]+' → '+nodes[v.to][2],v.value.toExponential(3))).join('')+
 Object.entries(f?.stocks||{}).map(([k,v])=>line(nodes[k.slice(0,-1)][2]+' · g C/m²',v.toExponential(3))).join('')+'</details><small>摄食按总摄入，排泄另列。图中省略大气交换与呼吸。</small>'
 if(f?.genetics)$('foodTruth').innerHTML+='<h3>群体遗传与活动</h3>'+Object.entries(f.genetics).map(([k,v])=>line(pretty(k)+' × '+v.n,'移动 '+fmt(v.motion,3)+' · 耐寒 '+fmt(v.cold,3)+' · 最深 '+v.generation+' 代')).join('')+
  line('当日出生 / 死亡 / 跨格移动',f.activity.births+' / '+f.activity.deaths+' / '+f.activity.moves)
 const trials=obs.book.eco,by=new Map()
 for(const e of trials)by.set(e.target,e)
 const inferred=[]
 for(const e of by.values())for(const effect of e.effects)if(effect.n>=2&&effect.support>effect.n*.5&&effect.m>0&&(e.group||effect.confirmed))inferred.push({from:effect.k,to:e.target,value:effect.m})
 $('foodGuess').innerHTML='<h3>研究者 · 候选消耗关系</h3>'+(inferred.length?networkSVG(nodes,inferred):'<small>尚无重复释放证据。</small>')+
 '<small>等环境样本中将目标碳库分别移除 75% 和 35% 或移出该类全部动物群，观察其他种群一日后的差。释放也可能来自竞争减弱。此图不读取实际摄食量。</small>'+
 trials.slice(-6).reverse().map(e=>'<div><b>D'+e.day+'　减少 '+pretty(e.target)+'</b>'+e.effects.map(v=>line(pretty(v.k)+' · '+v.sign+' '+v.support+'/'+v.n+(v.confirmed?' · 跨剂量支持':' · 待复测'),v.m.toExponential(3)+' g C/m²')).join('')+'</div>').join('')
}
function renderPerf(){
 const p=perf9,tm=p.times,h=p.physical||{}
 $('performanceReadings').innerHTML=stats([[p.fps??'—','rAF / 秒'],[fmt(p.step,1),'日步 ms'],[tm.length>1?fmt(1000*(tm.length-1)/(tm.at(-1)-tm[0]),2):'—','日 / 秒 · 含等待']])+
 line('世界与辅助 Worker',p.workers+' · 独立监测 '+(host?.pulse&&!host.failed?1:0)+' · 队列 '+waiting.size)+line('最近科研 / 选题 ms',fmt(p.research,1)+' / '+fmt(p.rank,1))+
 line('大气 / 水平水流 ms',fmt(h.air,2)+' / '+fmt(h.water,2))+line('垂直柱 / 生命 ms',fmt(h.column,2)+' / '+fmt(h.life,2))+
 line('界面更新 ms / 长任务',fmt(p.refresh,2)+' / '+(p.long??'不可用'))+line('图层包 / 回溯场估算 MiB',fmt(p.bytes/1048576,2)+' / '+fmt(p.checkpoints*w.N*fields.length*8/1048576,1))+
 line('站点帧 / 论文',obs.frames.length+' / '+obs.book.papers.length)+reportTiming10(p)+line('高精度 CPU · Float64',navigator.gpu?'可见 GPU 接口 · 未启用':'未检测到 GPU 接口')+
 '<small>rAF 为浏览器回调频率。图层包不含知识增量。浏览器无法提供系统利用率。</small>'
 $('expense').innerHTML=line('当前余额',freeLabel())+line('已执行研究调整',obs.book.funding?.length||0)+Object.entries(obs.book.charges).map(([k,v])=>line(taskLabel[k]||k,v)).join('')
}
function readCredit(id){
 const get=x=>+$(id+x).value
 return {mode:$(id+'Mode').value,initial:get('Funds'),period:get('Period'),amount:get('Amount'),cap:get('Cap')}
}
function syncCredit(){
 const r=obs.credit
 $('liveMode').value=r.mode;$('livePeriod').value=r.period;$('liveCap').value=r.cap;$('liveAmount').value=r.amount;$('liveFunds').value=0
 $('threads').value=perf9.workers-1-(perf9.analyst?1:0)
}

let viewPending=false
function requestPoint(){
 if(viewPending)return
 viewPending=true
 setTimeout(async()=>{
  try{if(w&&(sel!==w.selected||$('layer').value!==w.layer||w.focus10!==[...highlight10].join(',')))await command9('view')}
  catch(e){say(e.message)}
  finally{viewPending=false;if(w&&!host?.failed&&(sel!==w.selected||$('layer').value!==w.layer||w.focus10!==[...highlight10].join(',')))requestPoint()}
 },30)
}
function terminate9(u){if(u){u.pulse?.terminate();u.team?.forEach(t=>t.terminate());u.terminate()}}
