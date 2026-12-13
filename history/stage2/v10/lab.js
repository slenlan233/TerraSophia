'use strict'
let phi=0,preview=0,ecoResults=[],verifying=false
function activeField(){return obs.book.latent[phi]||obs.book.latent[0]}
let cold,warmRamp
function anomalyPixel(i){
 const f=activeField()
 if(!f||!publicCell(w,i))return '#192831'
 const v=fieldAt(f,{x:i%w.W,y:Math.floor(i/w.W)})
 const max=Math.max(...f.components.map(c=>Math.abs(c.amp)))
 return (v>0?warmRamp:cold)[round(100*clamp(Math.abs(v)/max))]
}
function renderLatent(){
 const result=obs.book.thermal?.at(-1)
 $('heatTest10').disabled=!!w.limited
 $('heatResult10').innerHTML=result?'<small>D'+result.day+' · '+result.cost+' 次独立曝光。用正反向温差和已知热脉冲区分偏置、热容与净输入。仅辨识相对稳定热通量，持续边界加热也可产生同一信号。</small>'+
  line('区域中位数',result.ambiguous?'无法分离偏置':fmt(result.baseline,3)+' W/m²')+
  line('超过四倍估计标准差',result.candidates.length+' 个公开站')+
  '<details><summary>各站结果与实验选择</summary>'+result.fits.map(p=>'<article><button class="link" data-i="'+p.i+'">'+pos(p.i)+'</button>'+
  (p.excess==null?' · 未辨明':line('热流 ± 标准差 W/m²',fmt(p.flux,3)+' ± '+fmt(p.sd,3))+line('有效热容 MJ/m²/K',fmt(p.capacity,2))+line('换向偏差 K',fmt(p.offset,3)))+
  '<small>温差 K / 脉冲 MJ/m² / 方向 / 响应 K</small>'+p.rows.map(r=>line(r.rule==='rank'?'区分参数':'减少方差',[r.gradient,r.pulse,r.orientation,fmt(r.y,5)].join(' / '))).join('')+'</article>').join('')+'</details>':
  '<small>'+(w.limited?'有限权限下不可使用平行样柱。':'等待量热研究。仪器会在隔离的平行样柱上改变梯度、脉冲与温度计方向。')+'</small>'
 const arr=obs.book.latent,f=activeField()
 $('variants').innerHTML=arr.map((v,j)=>'<button data-phi="'+j+'" class="'+(v===f?'on':'')+'">Ψ'+v.id+' '+pretty(v.k)+'</button>').join('')
 $('profile').hidden=!f
 if(!f){$('evidence').textContent='尚无通过筛查的空间结构。第 10 天起可以重新筛查。';$('sources').innerHTML='';return}
 const a=obs.audits[f.id]
 $('evidence').innerHTML='<div class="lead"><small>D'+f.first+' – D'+f.day+'　·　'+f.n+' 个训练点</small><h2>Ψ'+f.id+'　'+pretty(f.k)+'的空间偏差</h2>'+stats([[fmt(f.stability,2),'前后期相关'],[pct(f.gain),'调参降幅'],[a?pct(1-sq(a.rmse/a.base)):'—','留点降幅']])+
 '<p class="fine">加入该空间项后，'+a.n+' 个留出点的残差均方根由 '+fmt(a.base,5)+' 变为 '+fmt(a.rmse,5)+'。降幅按误差平方计算。</p></div><small>首个分量的投影强度 · 每两天一次</small>'
 plot($('profile'),f.trace.map(y=>({y})),['y'],['#c7baff'])
 $('sources').innerHTML='<div class="row"><button id="overlay">查看场分布</button><button data-target="'+f.k+'">研究次日变化 →</button></div>'+f.components.map((c,j)=>'<div class="line fine"><b>分量 '+(j+1)+'</b>　<button data-i="'+(round(c.x)+w.W*round(c.y))+'" class="link">'+fmt(c.x,1)+' , '+fmt(c.y,1)+' ↗</button><br>强度 '+fmt(c.amp,5)+'　半径 σ '+fmt(c.width,2)+' 格　轴比 '+fmt(c.aspect**2,2)+'</div>').join('')+
 '<p class="fine">额外加密 '+f.added+' 点。独立复测 4 次，标准差 '+fmt(f.assay.spread,5)+'。原读数偏差 '+fmt(f.assay.gap,5)+'。'+(f.assay.ambiguous?'偏差相对较大，需排查仪器。':'')+'稳定偏差也可能源于地貌、仪器或遗漏的协变量。无法仅凭这张图认定物理成因。</p>'
 const c=f.challenge
 if(c){
  const d=c.curve.at(-1)
  $('sources').innerHTML+='<div class="lead"><h3>配对反证 · '+c.conclusion+'</h3><p class="fine">选出海拔与纬度接近的两处样方 '+pos(c.high)+' 和 '+pos(c.low)+'。分叉后，将两处的水分、盐分、牧草、树冠、肥力和溶质设为相同水平，比较第 3 天的'+pretty(f.k)+'差。</p>'+line('处理效应',fmt(d.effect,5))+'<small>局部状态和邻域仍可能不同。单次配对不能识别唯一原因。</small></div>'
 }
 $('overlay').onclick=()=>{$('layer').value='phi';camera(1);refresh()}
}
function paintPanel(id,data,seed,lo,hi,palette){
 const el=$(id),g=el.getContext('2d')
 el.width=seed.W*8;el.height=seed.H*8
 rect(g,0,0,el.width,el.height,'#0a1a20')
 if(!data){g.fillStyle='#aac2c6';g.textAlign='center';g.fillText('等待实测',64,50);return}
 seed.pixels.forEach((p,j)=>rect(g,p%seed.W*8,Math.floor(p/seed.W)*8,8,8,palette[round(100*clamp((data[j]-lo)/Math.max(1e-8,hi-lo)))]))
}
function renderTwin(){
 const t=obs.twin,k=$('field').value
 $('duality').hidden=!t
 $('origin').textContent='选区 '+pos(sel)+'　'+(publicCell(w,sel)&&!w.geo.water[sel]?'可用':'请在西部陆地选点')+' · 24 × 18 样方。冻结后，只用自己的输出更新下一天。'
 if(!t)return
 const {seed,history,main,alternate}=t,rec=seed.records[k],day=history.length,dt=Math.min(main.length,preview||day||1)
 const pred=main[dt-1][k],alt=alternate[dt-1][k],actual=t.actual?.[k]||seed.inputs.map(x=>x[k]),same=day===dt
 const lo=Math.min(...pred,...actual),hi=Math.max(...pred,...actual)
 $('origin').innerHTML+=' <br>起点 D'+seed.day+'　左上 ('+seed.ox+', '+seed.oy+') · '+seed.ids.length+' 个陆地点。色标 '+fmt(lo,3)+' 至 '+fmt(hi,3)+'。'
 $('truthDate').textContent='+'+day+' 天';$('futureDate').textContent='+'+dt+' 天'
 paintPanel('real',actual,seed,lo,hi,normal);paintPanel('forecast',pred,seed,lo,hi,normal)
 paintPanel('residual',same?pred.map((v,i)=>Math.abs(v-actual[i])):null,seed,0,rec.scale,warmRamp)
 paintPanel('uncertainty',pred.map((v,i)=>Math.abs(v-alt[i])),seed,0,rec.scale,cold)
 for(const b of $('horizons').children)if(b.tagName==='BUTTON')b.classList.toggle('on',b.id==='sync'?!preview:+b.textContent===preview)
 $('verify').disabled=dt<=day&&!verifying
 $('verify').textContent=verifying?'暂停核验':dt<=day?'请选择尚未到达的日期':'推进主世界至 +'+dt+' 天'
 const milestones=[...new Set([1,5,30,96,day])].filter(d=>d&&d<=day).sort((a,b)=>a-b)
 $('validation').innerHTML='<small>下排从零到一个训练标准差。橙色为同日绝对误差，蓝色为两套方程之差。黑底为空白水域。</small>'+
 (day?'<table><tr><th>天</th><th>推演 RMSE</th><th>维持原值</th><th>周期</th><th>分歧</th></tr>'+milestones.map(d=>{const v=history[d-1][k];return '<tr><td>+'+d+'</td><td>'+fmt(v.rmse,5)+'</td><td>'+fmt(v.base,5)+'</td><td>'+fmt(v.season,4)+'</td><td>'+fmt(v.spread,4)+'</td></tr>'}).join('')+'</table>':'')
 if(seed.calibration&&!seed.hydro?.use[k]){
  const c=calibrationAt(seed,dt,k),v=history[dt-1]?.[k]
  $('validation').innerHTML+=line('历史回放 · 推演权重',pct(c.alpha))+line('经验 80% 半宽 / 实测覆盖',fmt(c.radius,4)+' / '+(v?pct(v.coverage):'待核验'))+'<small>由起点前 '+seed.calibration.span+' 天回放估计。更长时距沿用最远组。权重为零时保持初值。</small>'
 }
 renderProcessForecast(t,k,dt)
 const first=t.first[k],known=Object.keys(seed.records).filter(u=>seed.records[u].best.cost>0||seed.records[u].cycle)
 const links=Object.keys(seed.records).filter(u=>seed.records[u].inputs.includes(k))
 $('flowchart').innerHTML='<div class="lead"><b>'+pretty(k)+' · 经验分支 '+(rec.best.source?'复用 #'+rec.best.source:rec.best.cost||rec.cycle?'动态模型':'维持起点值')+'</b><div class="rule">'+formula(rec.best)+(rec.cycle?'<br>叠加区域周期修正 '+formula(rec.cycle):'')+'</div>'+line('输入',(rec.inputs.map(pretty).join('、')||'无外部量'))+line('下游',links.map(pretty).join('、')||'无')+'</div>'+
 (first?'<p class="fine">第 '+first.dt+' 天首次偏离超 0.5σ。最大偏差点 '+pos(first.i)+'。更早偏离的输入有 '+(first.predecessors.map(pretty).join('、')||'0 项')+'。仅提示排查顺序。</p>':'')+
 '<p class="fine">更新 '+known.length+' / '+twinKeys.length+' 种场。部分外部量用测站周期差，其他缺测量沿用原值。邻域边缘用自身值补齐。模型分歧没有经过概率校准。</p><details><summary>查看联合方程及边界</summary>'+Object.entries(seed.records).map(([u,r])=>'<div class="line fine">'+pretty(u)+' → '+formula(r.best)+(r.cycle?'<br>区域周期项 '+formula(r.cycle):'')+'<br>日变化上限 ±'+fmt(r.cap,5)+'</div>').join('')+'<small>潮位 · '+(seed.clock.period?formula(seed.clock):'维持原值')+'</small></details>'
}
function doseHTML(t){
 return '<h3>'+pretty(t.key)+' → '+pretty(t.k)+' · D'+t.day+'</h3><small>三个公开点，表中为相对不干预的平均差与点间标准差。</small><table><tr><th>设定值</th><th>首日</th><th>末日</th></tr>'+t.series.map(d=>'<tr><td>'+d.value+'</td>'+[d.curve[0],d.curve.at(-1)].map(v=>'<td>'+fmt(v.m,5)+' ± '+fmt(v.sd,5)+'</td>').join('')+'</tr>').join('')+'</table>'+(t.paper?line('理论 #'+t.paper+' 次日 RMSE / 零效应',fmt(t.error,6)+' / '+fmt(t.zero,6)):'')
}

function initLab(){
 cold=ramp([20,41,54],[80,192,241]);warmRamp=ramp([20,41,54],[255,185,91])
 options('field',twinKeys,pretty);$('field').value='m'
 $('grammar').textContent='算子 '+Object.keys(operations).join(' · ')
 $('openPhi').onclick=()=>{if(activeField())$('layer').value='phi';camera(1);switchTab(5)}
 $('openTwin').onclick=()=>switchTab(6)
 $('scan').onclick=()=>safely(async()=>{const f=await toolCall('infer_field');say('新增 '+f.length+' 个空间因子');refresh()})
 $('variants').onclick=e=>{if(e.target.dataset.phi!=null){phi=+e.target.dataset.phi;$('layer').value='phi';refresh()}}
 $('anchor').onclick=()=>{sel=obs.ids[Math.floor(obs.ids.length/2)];camera(1);refresh()}
 $('field').onchange=renderTwin
 $('launch').onclick=()=>safely(async()=>{
  await toolCall('forecast_patch',{i:sel,days:96});preview=5;refresh()
 })
 $('horizons').onclick=e=>{if(e.target.tagName==='BUTTON'){preview=+e.target.textContent||0;refresh()}}
 $('verify').onclick=()=>{if(runMode){say('当前演化将自动核验');return}run('play');verifying=true;stopAt=obs.twin.seed.day+(preview||1)}
 $('series').onclick=()=>safely(async()=>{await toolCall('dose_series',{i:sel,key:$('action').value,k:$('response').value,days:5});refresh()})
 for(const id of ['define','submitAst'])$(id).onclick=()=>safely(async()=>{
  const ast=JSON.parse($('expression').value)
  
  if(id==='define'){const d=await toolCall('define_variable',{ast});say('已添加局地变量 '+d.name)}
  else{await toolCall('register_expression',{k:$('target').value,ast});say('已冻结次日公式')}
  queueDay=-1;refresh()
 })
 $('dimBtn').onclick=async()=>{
  const e=$('unitNote')
  try{
   const d=await toolCall('check_equation',{k:$('target').value,ast:JSON.parse($('expression').value)})
   e.textContent='匹配目标。质量、长度、时间、温度指数为 ['+d.v.join(', ')+']，SI 倍率 '+d.scale+(d.affine?'，摄氏温标':'')
  }catch(err){e.textContent=err.message}
  refresh()
 }
 $('eco').onclick=async()=>{
  if($('eco').disabled)return
  $('eco').disabled=true;ecoResults=[]
  const prior=transfer(obs.book)
  try{
   for(const seed of [991,27,500]){
    $('eco').textContent='计算中 '+(1+ecoResults.length)+' / 3'
    await new Promise(resolve=>setTimeout(resolve,45))
    ecoResults.push(await auxiliary('stress',[seed,seed%3,prior]))
    $('ablate').innerHTML='<table><tr><th>RMSE</th><th>温度</th><th>水分</th><th>牧草</th><th>盐分</th></tr>'+ecoResults[0].results.map((r,j)=>'<tr><td>'+r.policy+'</td>'+Object.keys(r.metrics).map(k=>'<td>'+fmt(mean(ecoResults.map(v=>v.results[j].metrics[k].rmse)),5)+'</td>').join('')+'</tr>').join('')+'</table><p class="fine">迁移使用曾获支持的搜索阶数。没有记录的目标默认使用一阶扩展。各列为各世界 RMSE 的均值。</p>'
   }
  }finally{$('eco').disabled=false;$('eco').textContent='开始生态对照'}
 }
 $('ecoOut').onclick=()=>ecoResults.length?download('ecology-v10.json',JSON.stringify(ecoResults)):say('请先运行生态对照')
}
