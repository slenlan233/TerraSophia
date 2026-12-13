const $=s=>document.querySelector(s),latest=versions.at(-1),git='https://github.com/slenlan233/TerraSophia'
let en=+(localStorage.tsLang==='en'),active=versions.find(v=>'#'+v.id===location.hash)||latest
const tr=(z,e)=>en?e:z,read=k=>'?read='+encodeURIComponent(k)
function theme(){document.documentElement.classList.toggle('day',localStorage.tsTheme==='day')}
theme()
$('#theme').onclick=()=>{localStorage.tsTheme=localStorage.tsTheme==='day'?'night':'day';theme();draw()}
$('#lang').onclick=()=>{en=1-en;localStorage.tsLang=en?'en':'zh';render()}
function show(v){
 active=v
 document.querySelectorAll('.rail button').forEach((b,i)=>{b.classList.toggle('selected',versions[i]===v);b.setAttribute('aria-pressed',versions[i]===v)})
 $('.panel').innerHTML=`<a href="shots/${v.id}.jpg"><img alt="${v.title[en]}" src="shots/${v.id}.jpg"></a><div><small>${v.id.toUpperCase()}　 /　 ${v.perf}</small><h3>${v.title[en]}</h3><p>${v.method[en]}</p><b>${tr('证据与边界','EVIDENCE & LIMITS')}</b><p>${v.result[en]}</p><div class="actions"><a class="cta" href="${v.id}.html">${tr('进入世界','Launch')} ↗</a><a href="${read(v.report)}">${tr('研究记录','Record · ZH')}</a><a href="${git}/blob/main/${v.src}">${tr('源码','Source')}</a></div></div>`
}
async function render(){
 document.documentElement.lang=en?'en':'zh';$('#lang').textContent=en?'中文':'EN'
 $('nav').innerHTML=['museum','science','library','future'].map((k,i)=>'<a href="./#'+k+'">'+tr(['演化馆','原理','文献','展望'][i],['Museum','Science','Library','Future'][i])+'</a>').join('')
 const main=$('main'),doc=new URLSearchParams(location.search).get('read')
 if(Object.hasOwn(library,doc)){
  const res=await fetch(encodeURIComponent(doc)+'.article')
  main.innerHTML='<article><a href="./#library">← '+tr('研究文献','Library · original text')+'</a>'+await res.text()+'</article>';return
 }
 main.innerHTML=`<div class="hero"><div><small>山 海 求 知　 /　 GRID SCIENTIST</small><h1>TerraSophia</h1><strong>An evolving world.<br>An evolving understanding.</strong><p>${tr('世界不断演化，认知不断生长。<br>从 81 个格子到山海生态，观察一位不知道世界规则的研究者，如何设计实验、提出解释，又被明天的观测纠正。','From 81 cells to living watersheds. Follow a researcher without access to the rules as it designs experiments and revises theories against tomorrow’s observations.')}</p><div class="actions"><a class="cta" href="${latest.id}.html">${tr('启动','Launch')} ${latest.id.toUpperCase()} · ${latest.title[en]} ↗</a><a class="ghost" href="#museum">${tr('探索历代','Explore')} ↓</a></div></div><canvas width="960" height="900" aria-label="Imagined terrain"></canvas></div>
 <section id="museum"><small>01　 /　 EVOLUTION ATLAS</small><h2>${tr('演化博物馆','Evolution museum')}</h2><p>${tr('选择一代，点击截图查看原图。每个实验室单独存储。建议桌面单页体验，长跑请用本地站。','Pick an edition. Enlarge a screenshot or enter its lab. Saves are separate. Use one desktop tab and a local station for long runs. Original labs are in Chinese.')}</p>
 <div class="rail">${versions.map(v=>'<button>'+v.id.toUpperCase().replace('-STAGE',' · ' )+'</button>').join('')}</div><div class="panel"></div>
 <details><summary>${tr('对照历代方法与实测','Compare all editions')}</summary><table>${versions.map(v=>`<tr><td><a href="${v.id}.html">${v.id}</a></td><td>${v.method[en]}</td><td>${v.result[en]}</td><td>${v.perf}</td></tr>`).join('')}</table></details></section>
 <section id="science"><small>02　 /　 FIELD NOTES</small><h2>${tr('世界如何成为证据','From world to evidence')}</h2><div class="flow">${[tr('自然演化','Dynamics'),tr('观测边界','Observation'),tr('理论修订','Revision')].map((s,i)=>`<div><small>0${i+1} →</small><h3>${s}</h3>${tr(['太阳强迫改变热量分布，水沿地势迁移，土柱储水与植被相互影响。','测站只能给出有限读数。科学家用预算换取样本，无权直接读取隐藏状态。','比较候选模型，锁定预测，再等世界向前走。保留失败，让下一轮选题有据可循。'][i],['Solar forcing redistributes heat. Water moves across terrain and vegetation interacts with soil storage.','Stations return limited readings. The scientist spends a budget on samples without direct access to hidden states.','Compare candidates, register predictions and wait for observations. Failed forecasts inform the next question.'][i])}</div>`).join('')}</div>
 <p>${tr('V9 的反例 · 32 根普通仪器实验柱，分窗路径误差越低越好。','V9 counterexample · 32 ordinary columns, lower path error is better.')}</p>
 ${[['7.09%',tr('动态规划与模板','Planning + templates')],['6.23%',tr('等时近似 20 段粗测','20 coarse intervals')]].map(([n,t])=>`<div>${t}　${n}<div style="background:var(--mint);height:6px;margin:6px 0 14px;width:${parseFloat(n)*11}%"></div></div>`).join('')}<a href="?read=V9实测与性能">${tr('查看协议与噪声组','Inspect noise groups · ZH')} →</a></section>
 <section id="library"><small>03　 /　 RESEARCH LIBRARY</small><h2>${tr('研究文献','Research library')}</h2><p>${tr('原始报告按当时的引擎解读。未随站发布的档案以文件名标识。','Original Chinese records retain their historical context. Unbundled artifacts appear by filename.')}</p><div class="shelf">${Object.entries(library).sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true})).map(([k,t])=>`<a href="${read(k)}"><small>${k.match(/^V\d+/)?.[0]||'NOTES'}　 ↗</small>${t}</a>`).join('')}</div></section>
 <section id="future"><small>04　 /　 OPEN QUESTIONS</small><h2>${tr('下一次观测','Next observations')}</h2><p>${tr('能否跨气候复现实验？更复杂的研究策略能否在相同成本下超过简单基线？如何在资源受限时保留可核验证据？现阶段采用纯算法科学家。未来可在相同观测边界内比较更多认知架构。','Will results transfer across climates? Can richer strategies beat simple baselines at equal cost? How much evidence survives a tight memory budget? The current scientist uses no LLM. Other architectures can be compared under the same observation constraints.')}</p><a class="ghost" href="?read=README_V10">${tr('本地计算站指南','Local station · ZH')} ↗</a></section>`
 document.querySelectorAll('.rail button').forEach((b,i)=>b.onclick=()=>{show(versions[i]);history.replaceState(null,'','#'+active.id)})
 show(active);draw()
 if(location.hash)document.getElementById(versions.includes(versions.find(v=>'#'+v.id===location.hash))?'museum':location.hash.slice(1))?.scrollIntoView()
}
// Decorative relief, independent of all simulation data.
function draw(){
 const el=$('canvas');if(!el)return
 const g=el.getContext('2d'),{sin,cos,hypot,PI}=Math
 g.setTransform(1,0,0,1,480,450);g.clearRect(-480,-450,960,900)
 g.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--mint')
 for(let r of [372,396,420]){g.globalAlpha=.32;g.beginPath();g.arc(0,0,r,0,PI*2);g.stroke()}
 for(let i=0;i<120;i++){g.rotate(PI/60);g.beginPath();g.moveTo(0,396);g.lineTo(0,i%5?403:418);g.stroke()}
 g.globalAlpha=1
 const height=(x,y)=>{let h=0;for(let a=1;a<50;a*=2)h+=(sin((x+y*.6)*a/62+cos(y*a/83))+cos(y*a/45+sin(x*a/60)))*38/a;return h+55-hypot(x,y)*.23}
 for(let y=-360;y<360;y+=4){
  for(let x=-360;x<360;x+=3){
   let r=hypot(x,y);if(r>360)continue
   let z=height(x,y),l=height(x+3,y)-z,water=z<0
   let Y=y*.79-(water?3*sin(x/15+y/8):z)
   g.fillStyle=water?'hsl(190 54% '+(19+8*cos(z/10)+4*sin(x*y)+Math.max(0,18+z))+'%)':'hsl('+(155-z*.49)+' '+(45-z*.16)+'% '+Math.max(15,32+z*.31+l*2)+'%)'
   g.fillRect(x,Y,3.6,14)
   if(!water&&z%15<2){g.fillStyle='#ffe9a87a';g.fillRect(x,Y,4,1.6)}
  }
 }
 g.fillStyle='#eeb96d';g.beginPath();g.arc(222,-252,34,0,PI*2);g.fill()
}
render()
