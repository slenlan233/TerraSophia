'use strict'
let archiveFrame=-1
const hues=['#8cddbf','#efa769','#849cec','#d895df','#dfdd8a']
const latestStudy=()=>obs.book.campaigns.at(-1)
function classPixel(i){
 const c=latestStudy()?.macro
 return c&&publicCell(w,i)?hues[stateId(obs.readings(i),c)]:'#142937'
}
function classLegend(){
 const c=latestStudy()?.macro
 return c?c.centers.map((_,i)=>[hues[i],'C'+(i+1)+(c.passed?'':' · 候选')]):[['#142937','尚未划分']]
}
function drawWind(g,x0,y0,x1,y1,cell){
 const stride=Math.max(1,round(50/cell))
 g.strokeStyle='#ffe4a0';g.lineWidth=2.2*24/cell
 for(let y=y0;y<y1;y+=stride)for(let x=x0;x<x1;x+=stride){
  let u=x+.5,v=y+.5,theta=0
  g.beginPath();g.moveTo(24*u,24*v)
  for(let j=0;j<6;j++){
   const i=clamp(Math.floor(v),0,w.H-1)*w.W+clamp(Math.floor(u),0,w.W-1)
   theta=Math.atan2(w.a.v[i],w.a.u[i])
   u+=Math.cos(theta)*stride*.11;v+=Math.sin(theta)*stride*.11;g.lineTo(u*24,v*24)
  }
  for(const d of [-.58,.58]){g.moveTo(u*24,v*24);g.lineTo(u*24-160/cell*Math.cos(theta+d),v*24-160/cell*Math.sin(theta+d))}
  g.stroke()
 }
}
function renderSystem(){
 const s=latestStudy()
 $('ribbon').hidden=!s
 if(!s){$('concept').textContent='至少收集 32 帧公开观测后可以试验不同分类。';$('mechanisms').innerHTML='';return}
 const c=s.macro,l=s.law,h=s.invariant.closed
 $('concept').innerHTML='<div class="lead"><small>公开站 · 起算日 D'+s.day+'</small><h2>'+c.k+' 类环境状态　'+(c.passed?'通过筛选':'暂不复用')+'</h2>'+
 stats([[c.period||'—','温度相关峰 / 天'],[pct(c.gain),'检验误差降幅'],[c.n,'检验样本']])+
 '<p class="fine">比较 1–5 类划分，预测四天后水分、温度、牧草与展叶的变化。降幅相对单组均值，负值表示分类使预测变差。</p><button data-view="classes">查看当前分区</button></div><small>逐日占比最大的状态 · 从左到右</small>'
 const g=$('ribbon').getContext('2d'),dx=660/c.timeline.length
 c.timeline.forEach((n,i)=>rect(g,i*dx,0,Math.ceil(dx)+1,46,hues[n]))
 $('mechanisms').innerHTML=c.centers.map((center,i)=>{
  const order=center.map((z,j)=>({z,j})).sort((a,b)=>Math.abs(b.z)-Math.abs(a.z)).slice(0,3)
  return '<div class="line fine"><b style="color:'+hues[i]+'">C'+(i+1)+'</b>　'+order.map(({z,j})=>pretty(signals[j])+(z>0?' ↑':' ↓')+fmt(Math.abs(z),1)+'σ').join('　')+'</div>'
 }).join('')+'<div class="lead"><h3>封闭土柱 · '+(h?.passed?'发现候选不变量':'无稳定组合')+'</h3><div class="rule">'+(h?.formula||'—')+'</div><small>在独立土柱上检验每日变化</small>'+line('封闭 RMSE',h?.rmse.toExponential(2))+line('开放组最佳组合 RMSE',fmt(s.invariant.open?.rmse,5))+'<small>开放组独立搜索，系数可能不同。实验仪器可测深层储量，野外站无此权限。</small></div>'+
 (l?'<h3>自动构式 · '+pretty(l.k)+'</h3><div class="rule">'+renderExpr(l.ast)+'</div>'+line('候选 / 量纲拒绝',l.tried+' / '+l.rejected)+line('时间留段技能分',fmt(l.metric.skill))+'<small>筛查通过后才有机会加入次日公式竞争。</small>':'')+
 '<h3>时间记忆 · 预测三日变化</h3><small>指数记忆与即时回归比较。1 / 6 为单站或相邻编号站组，负值表示未受益。</small><table><tr><th>变量</th><th>站数</th><th>记忆 / 天</th><th>降幅</th></tr>'+s.memory.map(r=>'<tr><td>'+pretty(r.k)+'</td><td>'+r.radius+'</td><td>'+pretty(r.id.split('_')[0])+' '+r.id.split('_')[1]+'</td><td>'+(r.gain==null?'—':pct(r.gain))+'</td></tr>').join('')+'</table>'+
 '<details><summary>历次分类</summary>'+obs.book.campaigns.map(x=>line('D'+x.day+' · '+x.macro.k+' 类',pct(x.macro.gain))).join('')+'</details>'
}
let pastStamp
function paintArchive(){
 const f=w.history[archiveFrame<0?w.history.length-1:archiveFrame]
 if(!f)return
 const stamp=[f.day,sel,$('histField').value].join('-');if(stamp===pastStamp)return;pastStamp=stamp
 const k=$('histField').value||'f',g=$('past').getContext('2d'),dx=420/w.W,dy=315/w.H
 for(let i=0;i<w.N;i++)rect(g,(i%w.W)*dx,Math.floor(i/w.W)*dy,Math.ceil(dx)+1,Math.ceil(dy)+1,w.geo.water[i]?'#1b495d':normal[round(100*f[k][i]/255)])
 g.strokeStyle='#ffdc86';g.lineWidth=2;g.strokeRect(sel%w.W*dx-4,Math.floor(sel/w.W)*dy-4,9,9)
 $('histDate').textContent='D'+f.day+' · '+pretty(k)+' '+pct(f[k][sel]/255)+'　'+pos(sel)
}
function updateArchive(){
 const a=w.a,i=sel,t=w.ledger,s=latestStudy()
 $('openSystem').textContent=s?'C　'+s.macro.k+' 类环境假设　·　'+(s.macro.period?'自相关峰 '+s.macro.period+' 天':'周期未定')+'　查看证据 →':'C　累积时序观测　·　打开新概念 →'
 $('era').max=Math.max(0,w.history.length-1);$('era').value=archiveFrame<0?$('era').max:archiveFrame
 paintArchive()
 $('seasonNow').textContent=pos(i)+'　当前剖面 · '+(w.geo.water[i]?'外海边界':humanSeason(w,i))
 const strata=[['气柱水汽',a.q[i],'#284359'],['云水',a.cloud[i],'#2e4c58'],['雪水当量',a.ice[i],'#395c65'],['地表积水',a.pool[i],'#235258'],['上层土壤水',a.soil[i],'#604838'],['根层储水',a.deep[i],'#473b32'],['地下含水层',a.ground[i],'#193849']]
 $('section').innerHTML=strata.map(([name,v,color])=>'<div class="stratum spread" style="background:'+color+'"><span>'+name+'</span><b>'+fmt(v,2)+' mm</b></div>').join('')
 plot($('localGraph'),w.history.map(f=>({f:f.f[i]/255,leaf:f.leaf[i]/255,m:f.m[i]/255})),['f','leaf','m'],['#8ee5c0','#ffd286','#86c2fb'])
 const unit=x=>fmt(x/w.N,5),err=x=>(x/w.N).toExponential(2)
 $('budgetBox').innerHTML=t?line('大气交换 / 海界 mm',unit(t.exchange)+' / '+unit(t.ocean))+line('降水 / 蒸散 mm',unit(t.rain)+' / '+unit(t.evap))+line('储水变化 mm',unit(t.water.after-t.water.before))+line('水量残差 mm',err(t.water.error))+line('短波 / 净长波 MJ',unit(t.sun)+' / '+unit(t.longwave))+line('总热量变化 MJ',unit(t.energy.after-t.energy.before))+line('热量残差 MJ',err(t.energy.error))+line('盐 / 溶质残差',err(t.saltBudget.error)+' / '+err(t.residual))+line('输运稳定性上界',fmt(t.cfl,3))+'<small>当前步模拟器账本 · 科学家不可见。历史滑块只改变左图。</small>':'等待第一步更新'
 for(const el of $('quick').children)el.classList.toggle('here',el.dataset?.view===$('layer').value)
}
function initArchive(){
 options('histField',['f','m','leaf','g','snow','wetland'],pretty)
 $('era').oninput=()=>{archiveFrame=+$('era').value;paintArchive()}
 $('present').onclick=()=>{archiveFrame=-1;updateArchive()}
 $('histField').onchange=paintArchive
 $('auditJump').onclick=()=>$('chronicle').scrollIntoView({behavior:'smooth'})
 $('openSystem').onclick=()=>switchTab(7)
 $('study').onclick=()=>safely(async()=>{await toolCall('study_system');refresh()})
 $('pulseBtn').onclick=()=>safely(async()=>{
  const p=await toolCall('probe_water',{i:sel,value:12,days:8})

  $('pulseOutput').innerHTML='<h3>D'+p.day+' '+pos(p.i)+'　处理 − 对照</h3><table><tr><th>天</th><th>上层 mm</th><th>水深 mm</th><th>温度 °C</th></tr>'+p.history.map(r=>'<tr><td>'+r.t+'</td><td>'+fmt(r.difference.soil)+'</td><td>'+fmt(r.difference.pool)+'</td><td>'+fmt(r.difference.temp)+'</td></tr>').join('')+'</table>'
  refresh()
 })
 document.addEventListener('click',e=>{const k=e.target.dataset.view;if(k){$('layer').value=k;refresh()}})
}
