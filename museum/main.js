const $=s=>document.querySelector(s),latest=versions.at(-1),git='https://github.com/slenlan233/TerraSophia'
let en=+(localStorage.tsLang==='en'),active=versions.find(v=>'#'+v.id===location.hash)||latest
const tr=(z,e)=>en?e:z,read=k=>'?read='+encodeURIComponent(k)
function theme(){document.documentElement.classList.toggle('day',localStorage.tsTheme==='day')}
theme()
$('#theme').onclick=()=>{localStorage.tsTheme=localStorage.tsTheme==='day'?'night':'day';theme();draw()}
$('#lang').onclick=()=>{en=1-en;localStorage.tsLang=en?'en':'zh';render()}
const badge=v=>v.label.toUpperCase().replace('-STAGE',' · ')
function show(v){
 active=v
 document.querySelectorAll('.rail button').forEach((b,i)=>{b.classList.toggle('selected',versions[i]===v);b.setAttribute('aria-pressed',versions[i]===v)})
 $('.panel').innerHTML=`<a href="shots/${v.id}.png"><img alt="${v.display[en]}" src="shots/${v.id}.png"></a><div><small>${badge(v)}</small><h3>${v.display[en]}</h3><p>${v.story[en]}</p><div class="actions"><a class="cta" href="${v.id}.html">${tr('进入世界','Launch')} ↗</a><a href="${read(v.report)}">${tr('开发记录','Record · ZH')}</a><a href="${git}/blob/main/${v.src}">${tr('源码','Source')}</a></div></div>`
}
function about(){
 const chapters=[
 ['一场从九乘九开始的实验','An experiment in 81 cells','最早的 Grid Scientist 只有 81 个格子。你可以点亮中心格四周的邻居，再看下一刻中心格有没有变化。假如只能试几次，你会把机会用在哪几个格子上？研究员的第一项工作，就是学着挑一次有用的实验。','Grid Scientist began with 81 cells. Light up a few neighbours and watch what happens to the centre. With only a handful of chances, which arrangement would you try next? That choice was the first job of the scientist.'],
 ['模拟世界里的一场雨','Follow a rainstorm','从高处选一块地，等一场雨。水可能留在土壤里，也可能沿坡流向河道。阳光改变土壤的温度，植物生长又改变地表的状态。到了山海知微，你还能把视线移到地表以下，看同一块土地深处的变化。这里的山海由简化的规则生成，每次观察都属于这个模拟世界。','Pick a hillside and wait for rain. Water can stay in the soil or travel downslope to a river. Sunlight warms the soil and plants reshape the surface. In the latest edition you can also follow changes underground. These landscapes follow simplified rules.'],
 ['研究员怎样认识世界','How the scientist learns','你在画面上能看到的全景，研究员并不能直接看到。它要靠测站收集有限的读数，再决定下一次去哪里测、什么时候测。比如一条河早晚水量相同，中间有没有水流过？多测一次，也许就能分辨。现阶段的研究员靠算法选题、比较猜想和修正预测，不需要语言模型。','The scientist does not see your entire map. It has a budget for station readings and chooses where and when to look. A river can hold the same amount of water at dawn and dusk. Could it have flowed in between? One more reading might tell. Today algorithms choose tests and revise forecasts without a language model.'],
 ['亲手跟一次预测','Follow one forecast','进入山海知微，先开「演化」，让测站积累读数。暂停演化，打开「自主科研」，挑一条还在等待验证的预测。记住它说的日期和地点，再让世界继续往前走，回到「科学史」看看后来发生了什么。','Start 演化 to gather readings. Pause time, enable 自主科研 and choose a pending forecast. Note its date and location. Resume evolution, then visit 科学史 to see what happened.'],
 ['我们想走到哪里','Where this leads','如果换一种气候，过去学到的经验还能用吗？当观察一次的代价越来越高，研究员会更会挑问题吗？我们想让自然世界变得更丰富，也让不同的研究者有机会在同样的条件下学习。未来可以尝试新的智能架构，保留每一次能回头检查的预测。','Does a lesson travel to a different climate? When observations become expensive, will the scientist ask better questions? We want to grow the world and compare different kinds of intelligence under the same conditions, keeping forecasts that anyone can revisit.']]
 return `<article><a href="./#science">← TerraSophia</a><h1>${tr('山海求知','About TerraSophia')}</h1>${chapters.map(([z,e,a,b],i)=>`<h2>${tr(z,e)}</h2><p>${tr(a,b)}</p>${i===0||i===1?'<a href="shots/'+(i?latest.id:'v1')+'.png"><img alt="'+(i?latest.id:'v1')+'" src="shots/'+(i?latest.id:'v1')+'.png"></a>':''}`).join('')}<a class="cta" href="${latest.id}.html">${tr('进入世界','Launch')} ↗</a></article>`
}
function records(){
 const groups=new Map()
 for(const [k,title] of Object.entries(library).sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true}))){
  const group=k.match(/^V\d+/)?.[0]||(/PROTOCOL|README_V10/.test(k)?'V10':tr('起点与导读','Start here'))
  if(!groups.has(group))groups.set(group,[])
  groups.get(group).push(`<a href="${read(k)}">${title} ↗</a>`)
 }
 return `<section><a href="./#library">← TerraSophia</a><h2>${tr('开发与实验记录','Development & experiments')}</h2><p>${tr('从最早的构想到最近一次测试，按版本翻阅。部分原始数据和大存档只保留文件名。','Original notes in Chinese, grouped by version. Some local archives appear by filename only.')}</p>${Array.from(groups,([g,links])=>'<h3>'+g+'</h3><div class="shelf">'+links.join('')+'</div>').join('')}</section>`
}
async function render(){
 document.documentElement.lang=en?'en':'zh';$('#lang').textContent=en?'中文':'EN'
 $('nav').innerHTML=['science','museum','library','future'].map((k,i)=>'<a href="./#'+k+'">'+tr(['简介','演化馆','记录','展望'][i],['About','Museum','Notes','Future'][i])+'</a>').join('')
 const main=$('main'),q=new URLSearchParams(location.search),doc=q.get('read')
 if(q.has('about')){main.innerHTML=about();return}
 if(q.has('records')){main.innerHTML=records();return}
 if(Object.hasOwn(library,doc)){
  const res=await fetch(encodeURIComponent(doc)+'.article')
  main.innerHTML='<article><a href="?records">← '+tr('开发与实验记录','Development & experiments')+'</a>'+await res.text()+'</article>';return
 }
 main.innerHTML=`<div class="hero"><div><small>山 海 求 知　 /　 GRID SCIENTIST</small><h1>TerraSophia</h1><strong>An evolving world.<br>An evolving understanding.</strong><p>${tr('世界不断演化，认知不断生长。<br>从 81 个格子到山海生态，观察一位不知道世界规则的研究者，如何设计实验、提出解释，又被明天的观测纠正。','From 81 cells to living watersheds. Follow a researcher without access to the rules as it designs experiments and revises theories against tomorrow’s observations.')}</p><div class="actions"><a class="cta" href="${latest.id}.html">${tr('启动','Launch')} ${badge(latest)} · ${latest.title[en]} ↗</a><a class="ghost" href="#museum">${tr('探索历代','Explore')} ↓</a></div></div><canvas width="960" height="900" aria-label="Imagined terrain"></canvas></div>
 <section id="science"><small>01　 /　 ABOUT TERRASOPHIA</small><h2>${tr('项目简介','About the project')}</h2>
 <p>${tr('一场雨过后，山坡上的水去了哪里？如果看不到日历，又怎么知道春天快到了？','Where does rain go once it hits a hillside? Without a calendar, how would you know spring is near?')}</p>
 <p>${tr('山海求知把一位自主研究员放进不断变化的微型世界。你可以观察河流、土壤和生物的变化，也可以跟着它走一遍从提出猜想到验证预测的过程。','TerraSophia places an autonomous scientist in a changing miniature world. Watch rivers, soil and life change, or follow a single idea from the first guess to the day it meets a new observation.')}</p><a href="?about" class="ghost">${tr('详细介绍','Explore the project')} →</a></section>
 <section id="museum"><small>02　 /　 EVOLUTION ATLAS</small><h2>${tr('演化博物馆','Evolution museum')}</h2><p>${tr('选择一个版本，点击截图查看 4K 原图。各版本单独存档，建议在电脑上一次只打开一个世界。','Choose an edition. Click for a 4K view. Each lab saves separately. Use one desktop tab at a time. Labs are in Chinese.')}</p>
 <div class="rail">${versions.map(v=>'<button>'+badge(v)+'</button>').join('')}</div><div class="panel"></div>
 <details><summary>${tr('每一代都改进了什么？','What changed in each edition?')}</summary><table><thead><tr><th>${tr('版本','Edition')}</th><th>${tr('新变化与玩法','What you can try')}</th><th>${tr('还有哪些不足','What still needs work')}</th></tr></thead><tbody>${versions.map(v=>`<tr><td><a href="${v.id}.html">${badge(v)}</a></td><td>${v.story[en]}</td><td>${v.limit[en]}</td></tr>`).join('')}</tbody></table></details></section>
 <section id="library"><small>03　 /　 DEVELOPMENT LOG</small><h2>${tr('开发与实验记录','Development & experiments')}</h2><p>${tr('为什么给世界加上季节？研究员怎样学会追踪水流？这里收录了历代设计笔记、改进过程和测试结果，也记下了那些没奏效的尝试。','Why add seasons? How did the scientist learn to trace a flow? Browse design notes, changes, test results and ideas that did not work out.')}</p><a class="ghost" href="?records">${tr('按版本查看记录','Browse by edition')} →</a></section>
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


