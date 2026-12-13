'use strict'
// Observation-only. The scientist never sees the display registry, pixel texture or UI manifests.
const display10=new Map(),highlight10=new Set()
const landmarks10=[
 ['火线','#ff7939'],['雪盖','#eef8f2'],['烧迹','#6c6755'],['盐渍土','#bdac8d'],['高地裸岩','#a69c84'],['浅水','#419693'],['深水','#175a96'],['河槽','#329ba8'],['湖水','#247d99'],
 ['淡水泉','#73ffff'],['盐泉','#ffebda'],['渗流带','#ff8750'],['矿脉','#ceff59']
]
const range10={
 air:[-13,39,'°C'],upperT:[-13,39,'°C'],rockT:[-13,39,'°C'],temp:[-13,39,'°C'],subT:[-13,39,'°C'],
 dayLength:[0,24,'h'],upperQ:[0,24,'mm'],rockWater:[0,750,'mm'],basinDepth:[0,7000,'mm'],basinO:[0,55,'g/m²'],deep:[0,250,'mm'],ground:[0,250,'mm'],speed:[0,.25,'m/s'],soilC:[0,5000,'g C/m²'],light:[0,30,'MJ/m²'],wind:[-.25,.25,'m/s'],pressure:[-1/84,1/84,'距平指数']
}
const waterScale10={pool:80,ice:45,drain:12,flow:5,evap:4,cloud:3}
const logScale10={legume:[1,3],algae:[30,3],grazer:[100,3],oxygen:[1,3],waterN:[10,3],anaerobe:[1,3],seedBank:[30,4],pollinator:[800,4],pike:[9000,4],fish:[500,4],mineralN:[1,3],fungus:[1,3],herb:[1,3],sedge:[1,3],dust:[1000,6]}
for(const p of floraRich10)logScale10[p.key]=[1,4]
function scaleLegend10(k){
 if(range10[k])return [range10[k][0]+' '+range10[k][2],fmt(range10[k][1],5)+' '+range10[k][2]]
 if(logScale10[k]){
  const [a,b]=logScale10[k],unit=k==='dust'?'':k==='oxygen'?'g O₂/m²':['waterN','mineralN'].includes(k)?'g N/m²':'g C/m²'
  return ['0',fmt(Math.expm1(b)/a,5)+' '+unit+' · 对数']
 }
 return ['低','高']
}
function hover10(i){
 const key=$('layer').value
 const live=w.animalIndex10?.get(i)||[]
 const current=key==='earth'?[]:[layerNames[key]+(Number.isFinite(valueAt(i,key))?' '+fmt(valueAt(i,key),5):'')]
 const overlay=[...highlight10].filter(k=>!guilds[k]&&w.a[k]?.[i]>0).map(k=>pretty(k)+' '+fmt(w.a[k][i],4))
 return ['D'+w.day+' '+pos(i)+' '+cellName(i),...current,fmt(w.a.temp[i],1)+' °C','表土 '+pct(w.a.m[i]),'水 '+fmt(w.a.pool[i],1)+' mm',...overlay,...live.map(pretty)].join(' · ')
}
function registerAtlas10(){
 const add=(group,keys,colors,describe)=>keys.forEach((key,i)=>{
  display10.set(key,{key,group,name:labels[key]||key,color:colors[i%colors.length],hint:describe(key),mark:i%5})
 })
 add('陆地植物',['g','f','herb','sedge','legume',...floraRich10.map(p=>p.key)],['#89cc62','#348765','#efa2ff','#80bfff','#ffc76e','#317254','#cfb431','#bece7f','#afbaf7','#146447','#5dd6a4','#f28f80','#acdd6c','#d2b955','#529baa','#cb89cb','#c9d461','#cb896d','#e8d2bc','#60aaa1'],k=>{
  const t=floraRich10.find(a=>a.key===k)
  return t?'适温中心 '+t.opt+' °C / 根层权重 '+t.depth+' / C:N '+t.cn:'初级生产者 · 点选查看分布'
 })
 add('水生食物网',['algae','grazer','fish','pike'],['#8cdc64','#acd9ff','#edc673','#ea8274'],k=>({algae:'光照和溶解氮限制',grazer:'摄食藻类',fish:'摄食浮游动物',pike:'捕食小鱼'})[k])
 add('分解与传粉',['fungus','anaerobe','pollinator','seedBank'],['#ffbc5e','#ff7f97','#ffdf66','#ddba78'],k=>({fungus:'好氧分解',anaerobe:'积水环境分解',pollinator:'摄食花部并影响结实',seedBank:'一年生植物的休眠碳库'})[k])
 add('陆地动物',Object.keys(guilds),['#d68e49','#e6d6b7','#654539','#80482f','#ce6427','#9196b4','#cd9672','#b0ad9e','#f6e5c5','#d48b4d','#dbc3a9','#739acb','#8a5971','#cabb54','#588d86'],k=>'代表群 · 日活动尺度 '+guilds[k].move+' m · 食源 '+Object.keys(guilds[k].diet).map(pretty).join('、'))
 for(const [group,keys] of [['气象',['air','temp','flow','cloud','upperT','upperQ','cirrus','wind','ice','snow','pressure','sky','light']],['地貌与水文',['earth','pool','z','speed','bedChange','sediment','basin','basinDepth','basinO','oxygen','waterN','s']],['地下结构',['rockWater','ground','deep','m','rockT','subT','soilC','mineralN','dust']],['研究者推断',['errors','phi','classes']]]){
  for(const key of keys)display10.set(key,{key,group,layer:true,name:layerNames[key],hint:'切换至 '+layerNames[key]})
 }
 for(const key of Object.keys(layerNames))if(!display10.has(key))display10.set(key,{key,layer:true,group:'其他图层',name:layerNames[key],hint:'切换至 '+layerNames[key]})
 for(const [key,item] of display10)if(!item.layer&&layerNames[key])item.hint+=' · 双击查看连续分布'
 const update=()=>{if(w)showAtlas10(true)}
 $('atlas10').ontoggle=update;$('atlasFind').oninput=update;$('atlasHere').onchange=update
 $('atlasAll').onclick=()=>{highlight10.clear();redrawAtlas10()}
}
function redrawAtlas10(){
 textureKey=null;showAtlas10(true);mapLegend($('layer').value);draw()
 if(!viewPending)command9('view').catch(e=>say(e.message))
}
function icon10(g,k,x,y,size){
 const info=display10.get(k)
 if(!info)return
 g.save();g.translate(x,y);g.scale(size/16,size/16)
 if(guilds[k]){
  g.scale(2/3,2/3);drawAnimal({i:0,kind:k},0,g)
 }else{
  const c=info.color
  rect(g,2,11,12,2,'#132f33')
  if(info.group==='水生食物网'&&['fish','pike'].includes(k)){
   rect(g,3,5,10,6,c);rect(g,0,4,3,8,c);rect(g,10,6,2,2,'#132530')
  }else{
   rect(g,7,4,2,10,'#cbaa72')
   for(let n=0;n<3;n++){
    const r=info.mark===0?3+n:info.mark===1?5:info.mark===2?2+n%2:info.mark===3?6-n:3
    rect(g,8-r,3+3*n,r*2,3,c)
   }
   rect(g,6,2,3,3,'#f6f4cd')
  }
 }
 g.restore()
}
function inAtlas10(k){
 return w.diverse||!(guildAnimals10[k]||guildPlants10.some(p=>p.key===k))
}
function showAtlas10(force=false){
 if(!$('atlas10').open||!w)return
 if(!$('terrainGuide10').hasChildNodes())for(const [name,color] of landmarks10){
  const node=document.createElement('span')
  node.style.cssText='display:inline-block;border-left:10px solid '+color+';padding:0 8px;margin:4px;'
  node.textContent=name;$('terrainGuide10').append(node)
 }
 const filter=$('atlasFind').value.trim().toLowerCase(),here=$('atlasHere').checked
 const parent=$('atlasItems'),elements=new Map(),at=w.selected===sel?w.point:{}
 if(force||!parent.firstChild)parent.replaceChildren()
 for(const info of display10.values()){
  const {key:k,group,name}=info
  const animal=Object.hasOwn(guilds,k)
  const n=info.layer?null:animal?w.animals.filter(v=>v.kind===k).length:w.food?.stocks?.[k+'C']
  const value=animal?w.animals.filter(a=>a.i===sel&&a.kind===k).length:(at[k]||0)+(at[k+'Root']||0)
  let el=$('a10_'+k)
  if(!el){
   let wrap=elements.get(group)
   if(!wrap){
    wrap=document.createElement('details');wrap.open=group==='陆地植物'||group==='陆地动物'||!!filter
    const title=document.createElement('summary');title.textContent=group;wrap.append(title);parent.append(wrap);elements.set(group,wrap)
   }
   el=document.createElement('button');el.id='a10_'+k;el.title=info.hint
   if(!info.layer){
    const icon=document.createElement('canvas');icon.width=icon.height=24
    icon10(icon.getContext('2d'),k,0,0,24);el.append(icon)
   }
   el.append(document.createElement('span'))
   el.onclick=()=>{
    if(info.layer){$('layer').value=k;$('layer').onchange();return}
    if(highlight10.has(k))highlight10.delete(k)
    else if(highlight10.size<5)highlight10.add(k)
    else return say('为保证可读性，同时高亮最多 5 个物种')
    $('layer').value='earth';redrawAtlas10()
   }
   if(!info.layer&&layerNames[k])el.ondblclick=()=>{$('layer').value=k;$('layer').onchange()}
   wrap.append(el)
  }
  el.hidden=!inAtlas10(k)||!((name+k+info.hint).toLowerCase().includes(filter))||here&&!info.layer&&!value
  el.setAttribute('aria-pressed',info.layer?$('layer').value===k:highlight10.has(k))
  const mark=n==null?'':animal?' '+n+' 群':n>0?' · 有记录':' · 零库存'
  const title=name+mark
  if(el.lastChild.textContent!==title)el.lastChild.textContent=title
 }
 for(const sub of parent.children)sub.hidden=!sub.querySelector('button:not([hidden])')
 const live=Object.keys(guilds).map(k=>[k,w.animals.filter(v=>v.kind===k&&v.i===sel).length]).filter(x=>x[1])
 const mass=[...display10.values()].filter(x=>!x.layer&&!guilds[x.key]).map(({key:k,name})=>[name,(at[k]||0)*(k==='f'?TREE:plantScale[k]||1)+(at[k+'Root']||0)]).filter(v=>v[1]>0).sort((a,b)=>b[1]-a[1])
 $('atlasPoint').textContent=w.selected!==sel?'正在读取地块…':('人类实测 · D'+w.day+' '+pos(sel)+'　'+cellName(sel)+'　'+w.dx/1000+' km / 格　气温 '+fmt(at.air,1)+' °C　表温 '+fmt(at.temp,1)+' °C　水深 '+fmt(at.pool,1)+' mm　深层水 '+fmt(at.rockWater,1)+' mm　无机氮 '+fmt(at.mineralN,3)+' g/m²　'+live.map(([k,n])=>pretty(k)+' × '+n).join(' · ')+'　碳存量 g/m²　'+mass.map(([k,v])=>k+' '+(v<.01?v.toExponential(1):fmt(v,2))).join(' · '))
}
function overlay10(g){
 let n=0
 for(const key of highlight10){
  const c=display10.get(key)?.color
  if(guilds[key]){
   for(const a of w.animals)if(a.kind===key){
    const x=a.i%w.W*24,y=Math.floor(a.i/w.W)*24
    rect(g,x,y,24,24,'#0e2029');icon10(g,key,x,y,24)
   }
  }else if(w.a[key]?.length===w.N){
   const data=w.a[key]
   for(let i=0;i<w.N;i++)if(data[i]>0){
    const x=i%w.W*24+n*4,y=Math.floor(i/w.W)*24
    rect(g,x,y,6,14,'#152b30')
    rect(g,x+1,y+1,4,12,c)
   }
  }
  n++
 }
}
function reportTiming10(p){
 const rows=p.window||[],cpu=p.cpu||{}
 let out=line('CPU 后端 · 柱计算线程',(cpu.backend||'js')+' / '+(cpu.threads||1))+line('独立拟合线程',p.analyst?'1 · '+(p.fit?'已提交':'空闲'):'未启用')+line('最近拟合耗时',fmt(p.mathMs,1)+' ms')
 const limit=p.health?.pressure
 if(limit)out+=line('上次内存保护 · D'+limit.day,limit.initial+' → '+limit.after+' MiB 估算 / 当时保留 '+limit.threads+' 辅助柱线程')
 if(cpu.calls)out+=line('柱池 · 关键路径 / 其余 ms',fmt(cpu.critical,1)+' / '+fmt(cpu.wait-cpu.critical,1))+line('柱池 · 装包与回写 / 移交量',fmt(cpu.copy,1)+' ms / '+fmt(cpu.bytes/1048576,1)+' MiB')
 if(cpu.error)out+=line('Wasm 不可用','已回退 JS')
 if(!rows.length)return out
 const metric=k=>mean(rows.map(a=>a[k])),sorted=rows.map(x=>x.wall).sort((a,b)=>a-b)
 const q=v=>fmt(sorted[Math.ceil(rows.length*v)-1],1)
 const groups=[['自然与观测','ms'],['发布屏障','barrier'],['选题和专项','plan'],['回溯快照','checkpoint'],['保护与存档','protect'],['镜像','mirror'],['队列及往返','queue'],['界面同步','ui'],['播放与调度','gap'],['未分摊','unassigned']]
 const most=groups.slice().sort((a,b)=>metric(b[1])-metric(a[1]))[0]
 return out+'<h3>同窗计时 · '+rows.length+' 个完整步间隔</h3>'+line('端到端 · 日/秒',fmt(1000/metric('wall'),3))+line('P50 / P95 / P99 ms',[.5,.95,.99].map(q).join(' / '))+line('最高均值',most[0])+groups.map(([label,key])=>line(label+' ms',fmt(metric(key),2))).join('')+'<small>队列及往返含结构克隆和调度。绘图发生在动画帧中，可能与后台重叠。最近绘图 '+fmt(perf9.draw,2)+' ms。浏览器无法可靠获取系统提交内存、温度或降频。</small>'
}
function renderInsight10(){
 const b=obs.book,q=b.insight,m=b.memory,r=b.ratio,s=b.cadence
 $('insights10').innerHTML='<h3>当前证据与长期记忆</h3>'+line('活跃论文 / 语义索引',b.papers.length+' / '+(m?.cards||0))+line('冷页 / 读回记录 / 采用旧模型',[m?.examined||0,m?.retrieved||0,m?.uses||0].join(' / '))+
 (m?.latest||[]).slice(-3).map(t=>line('#'+t.origin+' → #'+t.id+' · '+pretty(t.k),t.used?'重新采用':'新模型保留')).join('')+
 (m?.projects||[]).slice(-4).map(t=>line('#'+t.paper+' '+pretty(t.parent)+' 残差 → '+pretty(t.child),fmt(t.corr,2)+' · '+({open:'待研究',unresolved:'未解',supported:'后续模型获支持'})[t.state])).join('')+
 (s?'<h3>日采样混叠 · 潮位</h3>'+line('起点 / 日内实测','D'+s.cutoff+' / '+s.count+' 份')+(s.rank?line(s.supported?'留出实测支持的周期':'尚有竞争解释',s.rank[0].frequency.map(x=>fmt(1/x,4)+' 天').join('、'))+line('四份留出读数 RMSE',fmt(s.rank[0].check,7)+' m'):'正在等待潮位计读数'):'')+
 (q?'<h3>定律 #'+q.parent+' · 条件消元</h3>'+line('消去 '+pretty(q.relation.name)+' · 新柱样本',q.relation.n)+line('差量 RMSE / 持续性 mm',fmt(q.relation.rmse,5)+' / '+fmt(q.relation.persistence,3))+line('无边界推演残差',q.fixed.residual.toExponential(2))+'<small>条件消元依赖其他库读数。稳态为模型内推导，未证明真实稳定性。</small>':'')+
 (r?.n?line('无量纲候选 / 时间留出误差',r.n+' / '+fmt(r.error,5))+'<small>'+r.terms.map(v=>pretty(v.k)+'^'+v.power).join(' × ')+' · 目标为次日表土相对变化</small>':'')
}
function renderLiveNest10(){
 const q=w.patch
 $('liveNest10').innerHTML=!q?'<small>均匀网格。可在新世界启用双向深层水热细化。</small>':
 '<h3>深层含水层 · 双向嵌套</h3><canvas id="patchMap10" width="256" height="256" style="width:100%;max-width:256px;image-rendering:pixelated"></canvas>'+line('母格 / 细格边长',pos(q.i)+' / '+w.dx/1000/q.n+' km')+line('净外排 / 热输出',fmt(q.exchange,6)+' mm / '+fmt(q.heat,5)+' MJ/m²')+line('水 / 热闭合误差',q.waterError.toExponential(1)+' / '+q.energyError.toExponential(1))+'<button id="patchGo10">定位母格</button>'
 if(q){
  const g=$('patchMap10').getContext('2d'),min=Math.min(...q.V),max=Math.max(...q.V),d=256/q.n
  q.V.forEach((v,i)=>rect(g,i%q.n*d,Math.floor(i/q.n)*d,d,d,mix([33,58,73],[127,231,191],(v-min)/(max-min||1))))
  $('patchMap10').title='水柱范围 '+fmt(min,4)+' – '+fmt(max,4)+' mm'
  $('patchGo10').onclick=()=>focusCell(q.i)
 }
}
