'use strict'
let flowView=0
const nodes8={q:[100,52,'水汽'],cloud:[307,52,'云水'],ice:[420,153,'冰雪'],pool:[243,169,'地表'],soil:[93,261,'表土'],deep:[247,349,'根层'],ground:[419,305,'地下']}
function networkSVG(nodes,links){
 const paths=[],labels8=[]
 for(let {from,to,value} of links){
  if(Math.abs(value)<1e-10)continue
  if(value<0){const tmp=from;from=to;to=tmp;value=-value}
  const [a,b]=nodes[from],[c,d]=nodes[to],len=Math.hypot(c-a,d-b),dx=(c-a)/len,dy=(d-b)/len
  const hue=flowView===2?'#ffd282':flowView===1?'#83ceff':'#86f0cd'
  const x=(a+c)/2-28*dy,y=(b+d)/2+28*dx
  paths.push('<path d="M'+(a+35*dx)+' '+(b+30*dy)+' Q'+x+' '+y+' '+(c-42*dx)+' '+(d-34*dy)+'" stroke="'+hue+'" stroke-width="'+clamp(1+Math.log1p(value)*1.3,1,5)+'" opacity=".82" fill="none" marker-end="url(#head8)"/>')
 }
 for(const [x,y,label] of Object.values(nodes))labels8.push('<rect x="'+(x-37)+'" y="'+(y-19)+'" width="74" height="38" rx="12" fill="#18414a" stroke="#417079"/><text fill="#cdf6ed" x="'+x+'" y="'+(y+6)+'" text-anchor="middle" font-size="17">'+label+'</text>')
 return '<svg viewBox="0 0 508 '+Math.max(393,...Object.values(nodes).map(p=>p[1]+28))+'" role="img" aria-label="有向交换网络"><defs><marker id="head8" orient="auto" markerWidth="9" markerHeight="9" refX="8" refY="4" markerUnits="userSpaceOnUse"><path d="M0 0L9 4L0 8Z" fill="#ffde93"/></marker></defs>'+paths.join('')+labels8.join('')+'</svg>'
}
function renderExchange(){
 const t=w.ledger,versions=obs.book.processes
 picker('netVersion',versions,'version')
 const p=versions.find(x=>x.version===+$('netVersion').value)||versions.at(-1)
 const previous=versions.find(x=>x.version===p?.version-1)
 const edges=v=>new Set((v?.net?.edges||[]).map(e=>e.from+':'+e.to)),a=edges(p),b=edges(previous)
 $('netChange').textContent=p?'#'+p.version+' · 新增 '+[...a].filter(k=>!b.has(k)).length+' / 移除 '+[...b].filter(k=>!a.has(k)).length:''
 let nodes=nodes8,links=[],title='由储量差推断的有效交换',scope='计量柱拟合样本的平均请求量 · mm/d。跨越中间储库的路径可能被合并。'
 const pulse=obs.book.chases?.at(-1),idx=+$('duration8').value||0
 const sample=pulse?.estimates[idx],truth=obs.tracerAudit[idx]
 $('pulseInfo').innerHTML=sample?'<div class="lead"><b>追踪同一批水的去向</b><small>D'+pulse.day+' · '+pos(pulse.i)+' · 复核实验 #'+pulse.parent+'</small><p class="fine">12 套标记配比，9 套反演、3 套复核。终点可以跨过多个储库。切换示踪去向与同柱实账，比较 1、6、24 小时。</p>'+line('留出标记误差 mm',sample.validation.toExponential(2))+line('末端收支误差 mm',sample.closure.toExponential(2))+line('24 h 未检出候选项',pulse.conflicts.length)+'<small>原模型拟合域与此标准湿柱不同，未检出不构成证伪。</small></div>':'<small>有收支证据后可以选择西部陆地，开展标准湿柱示踪。</small>'
 if(flowView>=3){
  title=flowView===3?'示踪 · 起点到终点':'同柱审计 · 直接转移累计'
  links=(flowView===3?sample?.links:truth?.links)||[]
  scope='标准湿柱，累计深度 mm。真实审计不向科学家返回。'
 }else if(flowView===1){
  title='自然世界 · 今日全域均值'
  scope='求解器记录的内部垂直通量 · mm/d。与实验柱环境不同，数值不能直接比较。'
  if(t&&t.upperCond!=null){
   nodes={upperQ:[91,31,'高层汽'],cirrus:[317,31,'高层云'],q:[91,115,'低层汽'],cloud:[317,115,'低层云'],ice:[445,185,'冰雪'],pool:[241,202,'地表'],soil:[76,284,'表土'],deep:[223,355,'根层'],ground:[414,273,'浅含水'],rockWater:[414,355,'深含水']}
   links=realLinks({...t,cond:t.cond-t.upperCond},w.N).concat([['q','upperQ',t.convected],['upperQ','cirrus',t.upperCond],['cirrus','cloud',t.falling],['ground','rockWater',t.leak]].map(([from,to,value])=>({from,to,value:value/w.N})))
   scope='全域内部垂直交换 · mm/d。负数表示反向。海岸和外部气团另记边界通量。'
  }else if(t){links=realLinks(t,w.N);scope='旧存档合并了高低层凝结，下一日开始分层报告。'}
 }else if(flowView===2){
  title='热账 · 今日全域均值'
  scope='MJ/m²/d，负数表示表中方向相反。图示主要热交换，完整的残差在自然档案中。'
  nodes={sun:[88,50,'短波'],sky:[415,50,'长波'],ground:[250,134,'地表'],air:[90,247,'空气'],q:[250,346,'潜热'],lower:[410,243,'深层']}
  if(t){
   nodes={...nodes,upper:[86,143,'高层'],rock:[410,348,'岩层']}
   links=[['sun','ground',t.sun],['ground','sky',t.longwave],['ground','air',t.sensible],['lower','ground',t.conduction],['ground','q',LV*(t.open+t.shallow)],['lower','q',LV*t.uptake],['q','air',LV*(t.cond-(t.upperCond||0))],['q','upper',LV*(t.upperCond||0)],['air','upper',t.layerHeat||0],['lower','rock',t.heatRock||0]].map(([from,to,value])=>({from,to,value:value/w.N}))
  }
 }else links=p?.net?.edges||[]
 for(const el of [...$('flowMode').children,...$('pulseView').children])el.classList.toggle('on',+el.dataset.flow===flowView)
 $('cycleDiagram').innerHTML='<h3>'+(flowView===1||flowView===2?'D'+w.day+'　':'')+title+'</h3>'+(links.length?networkSVG(nodes,links):'<p class="fine">等待实验或日步数据。</p>')+'<small>'+scope+'</small><details><summary>逐边查看数值</summary>'+links.map(e=>line(nodes[e.from][2]+' → '+nodes[e.to][2],fmt(e.value,6)+(e.beta!=null?' · '+fmt(e.beta,6)+' × '+(e.power===1?'x':e.power===2?'x²':'max(0, x − '+fmt(e.threshold,2)+')'):''))).join('')+'</details>'
 $('cycleSummary').innerHTML='<small>每组 52 根实验柱，追踪 6 日。记录分层读数和阀门剂量，预算 312。</small>'
 $('cycleAudit').innerHTML=''
 if(!p)return
 const {law,partial,concealed:c,audit}=p
 $('cycleSummary').innerHTML+='<div class="lead"><span class="label">D'+p.day+'　/　实验 '+p.version+'</span><h2>'+(law.passed?'开放收支通过留柱检验':'当前无法闭合')+'</h2>'+line('留柱误差 mm',law.rmse.toExponential(2))+line('移除地下读数后',fmt(partial.rmse,4)+' mm')+'<small>前 32 柱内寻找权重并复核。进水系数归一为 −1。外部大气不交换水。</small></div>'
 if(!audit)return
 $('cycleAudit').innerHTML='<div class="rule">Σ w Δ储量 = 进水 − '+fmt(law.coeff.outlet,5)+' × 出水<br>'+Object.keys(ports).map(k=>pretty(k).split(' ')[0]+'('+ports[k]+') × '+fmt(law.coeff[k],4)).join('　')+'</div><h3>漏掉的量能否重建？</h3><p class="fine">遮住地下读数，用收支缺口逐日累加。最后 10 根柱共 60 步，重建相对初值的误差为 '+c.rmse.toExponential(2)+' mm。若边界也漏测，则无法据此定位储库。</p>'+
 '<h3>留柱推演 · 误差越小越好</h3><table><tr><th>理论</th><th>逐步 RMSE</th><th>收支漂移</th><th>末日</th></tr>'+Object.entries(audit).map(([k,v])=>'<tr><td>'+({free:'独立回归',persist:'保持',projected:'收支投影',network:'通量网络',joint:'联合回归',jointProjected:'联合投影'})[k]+'</td><td>'+fmt(v.rmse,3)+'</td><td>'+fmt(v.drift,4)+'</td><td>'+fmt(v.final,3)+'</td></tr>').join('')+'</table><small>单位 mm。预测只用阀门指令。另 10 根柱选择边数。末组不用于边数搜索，参与迁移决策。</small>'+line('迁移至观测样方',p.accepted?'进入竞争':'等待更多证据')+'<details><summary>版本与证据</summary>'+obs.book.processes.map(u=>line('D'+u.day+' · #'+u.version,u.net?.edges.length+' 条边 / '+u.law.rmse.toExponential(2))).join('')+'</details>'
}
function updateEarth(){
 const p=obs.book.processes.at(-1)
 $('focusBalance').innerHTML='<b>通量网络　↗</b><small>'+(p?.net?'双阀收支误差 '+p.law.rmse.toExponential(1)+' mm　·　'+p.net.edges.length+' 条推断边':'运行计量柱实验，搜索开放系统收支')+'</small>'
 const t=w.ledger
 $('clock8').textContent=w.dx*w.W/1000+' × '+w.dx*w.H/1000+' km　·　'+(t?t.steps+' 子步 · '+t.airSteps+' 次大气输运':'尚无日步')
 plot($('thermalPlot'),w.trace||[],['land','ocean'],['#ffd292','#8dc9ff'])
 plot($('sunPlot'),w.trace||[],['flux'],['#ffd292'])
 $('account8').innerHTML=t?[['碳净交换 g/m²',fmt(t.carbon.net/w.N)],['氮净交换 g/m²',fmt(t.nitrogen.net/w.N,7)],['碳 / 氮残差 g/m²',[t.carbon,t.nitrogen].map(v=>(v.error/w.N).toExponential(1)).join(' / ')],['泥沙残差 kg/m²',(t.mud.error/w.N).toExponential(2)],['地表限流面次',pct(t.limited/(t.faces||1))],['海界携热 MJ/m²',fmt(t.seaHeat/w.N)]].map(x=>line(...x)).join(''):''
}
function renderProcessForecast(t,k,dt){
 const h=t.seed.hydro,r=t.hydrology
 $('processForecast').innerHTML=''
 if(!r)return
 const a=r.result[dt-1],s=t.history[dt-1]?.m.process
 $('processForecast').innerHTML='<div class="lead"><b>五库样方 · '+(h.stack?'独立分支组合':h.use[k]?'使用通量分支':'使用经验分支')+'</b>'+line('柱网速率乘数',fmt(h.model.rateScale))+line('内部收支最大残差 mm',r.drift.toExponential(1))+line('未解释交换绝对均值',fmt(r.external,3)+' mm/d')+
 (h.competition?'<h3>历史回放 · 竞争模型</h3><small>起点 D'+h.competition.origins.join(' / D')+'，各 8 天。下表为相对保持的表土和水汽误差平方比。短期回放最优 '+h.competition.winner+'。</small>'+h.competition.scores.map(q=>line(({legacy:'旧聚类闭合',carried:'原柱网',refit:'野外重估',boundary:'仅边界'})[q.mode],fmt(q.m,3)+' / '+fmt(q.vapor,3))).join(''):'')+(h.stack?renderWeights10(t,k,dt):'<small>近期历史中优于保持、优于仅边界模型且速率非零时，才启用对应的通量预测。未解释交换含地下、邻格及模型误差。</small>')+line('+'+dt+' 日低水分占比预测',pct(mean(a.event)))+'<small>阈值为历史表土饱和度下四分位 '+pct(h.threshold)+'，三条轨迹投票，尚未校准。</small>'+(s?line('实测占比 / Brier',pct(s.frequency)+' / '+fmt(s.brier))+line('表土 RMSE · 网 / 经验',fmt(s.network)+' / '+fmt(s.reference)):'')+'</div>'
}
function renderWeights10(t,k,dt){
 const c=t.seed.calibration,b=c.bands.find(q=>dt<=q.end)||c.bands.at(-1),w=b.fields[k]||b.fields.m
 return '<h3>独立推演 · 组合权重</h3>'+line('经验 / 重估交换图 / 保持',pct(w.alpha)+' / '+pct(w.beta)+' / '+pct(1-w.alpha-w.beta))+
 line('留站均方误差 · 经验 / 无内部边 / 组合',[w.risk.ref,w.risk.nullRisk,w.risk.score].map(x=>x.toExponential(2)).join(' / '))+
 '<small>模型来自当前实验柱。用 D'+c.origin+' 前的野外数据回放，按时距与观测站筛选，验证点 '+w.n+' 个。未解释交换含地下、邻格和误差。'+(dt>c.span?'该时距尚无回放数据，沿用最末权重。':'')+'</small>'
}
function initExchange(){
 $('focusBalance').onclick=()=>switchTab(8)
 $('flowMode').onclick=e=>{if(e.target.dataset.flow!=null){flowView=+e.target.dataset.flow;renderExchange()}}
 $('pulseView').onclick=$('flowMode').onclick
 $('duration8').onchange=()=>{if(flowView<3)flowView=3;renderExchange()}
 $('chaseBtn').onclick=()=>safely(async()=>{await toolCall('trace_exchange',{i:sel});flowView=3;refresh()})
 $('investigate').onclick=()=>safely(async()=>{await toolCall('investigate_balance');flowView=0;refresh()})
}
