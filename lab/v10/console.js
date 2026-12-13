'use strict'
// The console displays snapshots. Rendering never calls the simulator or the research planner.
const opt10={days:'persistDays',seconds:'persistSecs',memory:'ram10',archiveMB:'disk10'}
const MiB10=n=>fmt((n||0)/1048576,2)
function fillSafety(){
 const h=perf9.health
 for(const [k,id] of Object.entries(opt10))$(id).value=h.limits[k]
 $('micro10').hidden=true
 for(const id of ['patchFacts','archive10','gens10','chains10'])$(id).replaceChildren()
 $('older10').disabled=$('segment10').disabled=true
 coldView10=null;resetGrowth10()
}
function warning10(msg){
 $('guard10').hidden=!msg;$('guard10').textContent=msg||''
}
function showHealth(){
 const h=perf9.health
 if(!h||!w)return
 const saved=h.last==null?'尚未保存':'存档 D'+h.last
 $('health10').textContent=h.fault?'保护暂停 ↗':saved+' ↗'
 if(h.fault&&runMode)pause()
 warning10(h.fault||h.storageWarning||(h.detached?'恢复了活跃进度，原冷档不在本机。请保留完整备份。':h.fallback?.length?'已跳过校验失败的版本，恢复到 D'+h.last:''))
 if(tab!==13)return
 $('limits10').innerHTML=stats([[h.estimated,'估计占用 MiB'],[h.pending,'待归档批次'],[h.writes,'本轮提交']])+
  line('保护阈值 76% / 92%',Math.floor(h.limits.memory*.76)+' / '+Math.floor(h.limits.memory*.92)+' MiB')+
  line('水动力模式 / 今日子步',(w.adaptiveFlow?'自适应':'基础')+' / '+(w.ledger?.waterSteps??'—'))+
  line('水流最大请求 CFL / 限流面占比',w.ledger?fmt(w.ledger.hydroCFL,3)+' / '+pct(w.ledger.limited/Math.max(1,w.ledger.faces)):'—')+
  line('最近完整恢复点',saved)+line('常用数据 / 冷档 MiB',MiB10(h.bytes)+' / '+MiB10(h.coldBytes))+
  line('全库冷档净载荷 / 限额 MiB',(h.diskBytes==null?'未知':MiB10(h.diskBytes))+' / '+h.limits.archiveMB)+
  line('最近写入分块 / 全部分块',(h.changed??'—')+' / '+(h.blocks??'—'))+
  line('后台消息间隔',host.beat?fmt((performance.now()-host.beat)/1000,1)+' 秒':'等待消息')+
  line('待返回命令',waiting.size+' / 4')
}
function renderTimeline(){
 const b=obs.book,c=b.counter||{},latest=b.models||[],history=b.papers
 showGrowth10()
 $('milestones').innerHTML=stats([[(c.papers||0)+history.length,'完成前瞻检验'],[(c.paths||0)+b.paths.length,'示踪研究'],[b.spent,'已用经费']])+
  line('近期论文中获支持 / 失配',history.filter(p=>p.status==='支持').length+' / '+history.filter(p=>p.status==='失配').length)+
  '<small>计数含归档。状态统计只看常用窗口中的 '+history.length+' 篇。研究次数不能衡量发现质量。</small>'
 const arms=Object.entries(b.strategy||{}).flatMap(([noise,states])=>Object.entries(states).map(([arm,v])=>
  line(noise+' · '+arm+' × '+v.n,'平均效用 '+fmt(v.reward/v.n,4))))
 $('arms').innerHTML=arms.join('')||'<small>等待独立分时测量。</small>'
 if(arms.length)$('arms').innerHTML+='<small>按候选策略累计。效用由独立一小时复测的相对偏差和实验成本计算。实际执行分支见方法台。</small>'
 $('coupling').innerHTML=latest.slice(-5).reverse().map(p=>{
  const a=p.scores.m
  return line('D'+p.origin+' → D'+p.day,'水分 RMSE '+fmt(a.rmse,4)+' / 持续 '+fmt(a.base,4))+
   (a.process?line('网络 / 经验参考',fmt(a.process.network,4)+' / '+fmt(a.process.reference,4)):'')
 }).join('')||'<small>暂无已到期预测。</small>'
 const entries=history.map(p=>[p.end,'#'+p.id+' · '+pretty(p.k)+' · '+p.status+' · 技能分 '+fmt(p.public.skill,3)])
 for(const x of b.notes)entries.push([x.day,x.text||x.reason||''])
 for(const e of b.eco)entries.push([e.day,'干预 · '+pretty(e.target)+' · '+e.effects.length+' 项响应'])
 const pick=$('topic10').value
 $('recent10').replaceChildren(...entries.sort((a,b)=>b[0]-a[0]).filter(x=>!pick||x[1].includes(pick==='分类'?'划分':pick)).slice(0,30).map(([d,note])=>{
  const item=document.createElement('article'),at=document.createElement('time')
  at.textContent='D'+d;item.append(at,note);return item
 }))
}
function renderCross(){
 if(w.selected!==sel){$('section10').textContent='等待公开显示快照';return}
 const a=w.point
 const row=(title,heat,water)=>'<div><b>'+title+'</b>'+line('温度',fmt(heat,2)+' °C')+line('水储量',fmt(water,2)+' mm')+'</div>'
 $('section10').innerHTML='<small>真实状态 · '+pos(sel)+' · D'+w.day+' · 按层示意</small>'+
  row('自由大气 · 上层',a.upperT,a.upperQ+a.cirrus)+row('近地大气',a.air,a.q+a.cloud)+
  row('地表与表土',a.temp,a.pool+a.soil+a.ice)+row('根区与浅层地下水',a.subT,a.deep+a.ground)+row('深含水层',a.rockT,a.rockWater)+
  (a.basinDepth>0?row('湖海底层',a.basinHeat/(CW*a.basinDepth),a.basinDepth)+line('底层溶氧',(a.basinO/a.basinDepth*1000).toFixed(2)+' mg/L')+line('底层盐浓度',fmt(1000*a.basinSalt/a.basinDepth,2)+' g/L'):'')
}
async function plotPatch10(){
 const token=epoch,p=await command9('nest',{i:sel,n:+$('refine').value,open:$('openPatch10').checked})
 if(token!==epoch)return
 const canvas=$('micro10'),g=canvas.getContext('2d'),size=canvas.width/p.n,max=Math.max(...p.h)
 canvas.hidden=false
 p.h.forEach((depth,i)=>{
  g.fillStyle=mix([69,54,38],[102,220,246],max?Math.log1p(depth)/Math.log1p(max):0)
  g.fillRect((i%p.n)*size,Math.floor(i/p.n)*size,size,size)
 })
 $('patchFacts').innerHTML=line('冻结于 D'+p.day+' · '+pos(p.i),p.n+' × '+p.n+' · '+p.dx+' m')+
 line('积水深度 · 对数着色',fmt(Math.min(...p.h),3)+' – '+fmt(max,3)+' mm')+
 line(p.open?'边界交换 · 入 / 出 kg':'四周封闭 · 入 / 出 kg',p.budget[0].in.toExponential(2)+' / '+p.budget[0].out.toExponential(2))+
 p.budget.map((x,j)=>line(['水量','盐','无机氮','显热'][j]+'残差',x.residual.toExponential(2)+' '+['kg','kg','g','MJ'][j])).join('')+
 '<small>固定父格与边界六小时。输入为该格近一日的平均降水率，子格暂不反向修改父格。</small>'
}
let coldView10=null
async function coldPage10(h){
 check(h,'尚无已提交的历史段')
 const token=epoch,r=await command9('archive',{h})
 if(token!==epoch)return
 coldView10={...r,h}
 $('archive10').textContent=r.rows.map(([k,d,n,s])=>'D'+d+' · '+k+' × '+n+'  '+s).join('\n')
 $('older10').disabled=!r.prev;$('segment10').disabled=false
}
async function listHeads10(){
 const heads=await command9('archive')
 const region=$('gens10')
 region.replaceChildren()
 for(const h of heads.sort((a,b)=>b.seq-a.seq)){
  const btn=document.createElement('button')
  btn.textContent=(h.key==='manual'?'手动':'自动 #'+h.seq)+' · D'+h.day+' · 种子 '+h.seed+' · '+MiB10(h.bytes)+' MiB'
  btn.onclick=()=>safely(()=>restorePoint10('load',{key:h.key,seq:h.seq}))
  region.append(btn)
 }
 if(!heads.length)region.textContent='当前本地来源还没有保存过世界。'
}
async function restorePoint10(op,args){
 if(!confirm('用所选进度替换当前世界？未存档的修改将丢失。'))return
 pause();epoch++
 await command9(op,args)
 say('已恢复 · D'+w.day)
}
// One compressed segment in flight at a time. A new save cannot change the pinned tail.
async function streamBackup10(){
 check(typeof window.showSaveFilePicker==='function','当前浏览器不支持流式文件写入，可分别导出进度和单段')
 const output=await window.showSaveFilePicker({suggestedName:'Grid10-'+w.seed+'-D'+w.day+'.gs10all'})
 const f=await output.createWritable()
 const token=epoch
 try{
  const {hot,tail}=await command9('bundle',{sel})
  const write=async data=>{
   const size=new DataView(new ArrayBuffer(4));size.setUint32(0,data.size??data.byteLength,true)
   await f.write(size.buffer);await f.write(data)
  }
  await f.write('GSA1');await write(hot)
  let h=tail,count=0
  while(h){
   check(token===epoch&&++count<=100000,'世界已变或链长度超限')
   const r=await command9('archive',{h})
   await write(r.page);h=r.prev
   $('archive10').textContent='已导出 '+count+' 个归档段'
  }
  await f.close();say('进度及 '+count+' 段冷档已导出')
 }catch(e){await f.abort().catch(()=>{});throw e}
}
function haltHost10(worker,msg){
 if(!worker||worker!==host||worker.failed)return
 worker.failed=true;pause();epoch++
 for(const p of waiting.values())p.reject(Error(msg))
 waiting.clear();terminate9(worker);detail='后台已停止';runningLabel()
 warning10(msg+'。请刷新页面并读取最近的完整存档。')
}
function initConsole10(){
 const bind=(id,fn)=>{$(id).onclick=()=>safely(async()=>{
  $(id).disabled=true
  try{await fn()}finally{$(id).disabled=false}
 })}
 $('health10').onclick=()=>switchTab(13)
 $('topic10').onchange=renderTimeline
 $('growthKey').onchange=()=>showGrowth10(true)
 for(const key of ['historyRoot10','historyPrev10'])$(key).onclick=()=>safely(async()=>{
  $('historyRoot10').disabled=$('historyPrev10').disabled=true
  try{await readOlder10(key==='historyRoot10')}finally{$('historyPrev10').disabled=!olderSegment10;$('historyRoot10').disabled=false}
 })
 $('import9').onclick=()=>restore9(9)
 bind('heads10',listHeads10);bind('patch10',plotPatch10)
 bind('kernel10',async()=>{
  $('bench10').textContent='正在测量独立分支…'
  const {rows}=await auxiliary('kernel',[])
  const el=$('bench10')
  el.replaceChildren()
  for(const x of rows){
   const row=document.createElement('p')
   row.textContent=x.mode+' · '+x.steps+' 步 · '+(x.error||('计算 '+fmt(x.ms,3)+' ms · 准备 '+fmt(x.init,3)+' ms'+(x.read!=null?' · 回读 '+fmt(x.read,3)+' ms · '+x.adapter:'')+' · 最大偏差 '+x.max.toExponential(2)+' · 格均漂移 '+x.drift.toExponential(2)))
   el.append(row)
  }
 })
 bind('heatTest10',async()=>{const r=await toolCall('thermal_probe',{});renderLatent();say('量热完成 · '+r.cost+' 次曝光')})
 bind('safetyApply',async()=>{
  const options=Object.fromEntries(Object.entries(opt10).map(([k,id])=>[k,+$(id).value]))
  await command9('settings',{options,sel});say('保护设置已应用')
 })
 bind('retry10',async()=>say('已自动保存 · D'+await command9('autosave',{sel})))
 bind('portable10',async()=>download('Grid10-'+w.seed+'-D'+w.day+'.gs10',await command9('backup',{sel}),'application/octet-stream'))
 $('restoreFile').onclick=()=>$('read10').click()
 $('read10').onchange=()=>{
  const file=$('read10').files[0];$('read10').value=''
  if(file)safely(()=>restorePoint10('restore',{file}))
 }
 bind('allCold',streamBackup10)
 bind('cold10',()=>coldPage10(perf9.health.tail))
 bind('roots10',async()=>{
  const token=epoch,list=await command9('roots')
  if(token!==epoch)return
  const area=$('chains10')
  area.textContent=list.length?'最近 40 条以内，点选后逐段查阅。':'尚无冷档。'
  for(const row of list){
   const b=document.createElement('button')
   b.textContent='种子 '+row.seed+' · D'+row.day+' · '+MiB10(row.coldBytes)+' MiB'
   b.onclick=()=>safely(()=>coldPage10(row.tail));area.append(b)
  }
 })
 $('older10').onclick=()=>safely(()=>coldPage10(coldView10?.prev))
 $('segment10').onclick=()=>{if(coldView10)download(coldView10.h+'.gz',coldView10.page,'application/gzip')}
 // Independent of the world event loop. Do not interpret laptop sleep as a timeout.
 let auto=false
 setInterval(()=>{
  if(!host||host.failed||!w)return
  if(waiting.size)return
  if(tab===13&&!document.hidden)showHealth()
  const h=perf9.health
  if(h?.dirty&&!h.fault&&!auto&&Date.now()-h.at>=1000*h.limits.seconds){
   auto=true
   command9('autosave',{sel}).catch(e=>{pause();warning10(e.message)}).finally(()=>auto=false)
  }
 },1500)
}
