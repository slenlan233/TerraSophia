'use strict'
// No scientific policy calls or data writes. Retain one compressed-history projection only.
let growthStamp10='',olderSegment10=null,growthEpoch10=0
function resetGrowth10(){
 growthStamp10='';olderSegment10=null;growthEpoch10++
 $('historyPrev10').disabled=true
 for(const id of ['historyList10','historyRange10','growthKey','growth10','lineage10'])$(id).replaceChildren()
}
function showGrowth10(force=false){
 const {papers,procedures}=obs.book,sel=$('growthKey')
 const stamp=[papers.at(-1)?.id,procedures?.at(-1)?.id,procedures?.at(-1)?.day].join('/')
 if(!force&&growthStamp10===stamp)return
 growthStamp10=stamp
 const counts=new Map()
 for(const p of papers)counts.set(p.k,(counts.get(p.k)||0)+1)
 const previous=sel.value
 sel.replaceChildren(...[...counts].sort((a,b)=>b[1]-a[1]).map(([k,n])=>new Option(pretty(k)+' × '+n,k)))
 if(counts.has(previous))sel.value=previous
 const rows=papers.filter(p=>p.k===sel.value)
 const values=rows.flatMap(p=>[p.public.skill,p.hold?.skill]).filter(Number.isFinite)
 const floor=Math.min(-.1,...values),roof=Math.max(.1,...values)
 const x=t=>32+(t-rows[0].end)*304/Math.max(1,rows.at(-1).end-rows[0].end)
 const y=a=>11+78*(roof-a)/(roof-floor)
 function series(k,colour){
  let svg='',prev
  for(const row of rows){
   const v=row[k]?.skill
   if(!Number.isFinite(v)){prev=null;continue}
   const a=x(row.end),b=y(v)
   if(prev)svg+='<path stroke="'+colour+'" fill="none" d="M'+prev.x+','+prev.y+' L'+a+','+b+'"/>'
   svg+='<circle cx="'+a+'" cy="'+b+'" r="2.8" fill="'+colour+'"><title>D'+Number(row.end)+' · #'+Number(row.id)+' · '+fmt(v,4)+'</title></circle>'
   prev={x:a,y:b}
  }
  return svg
 }
 $('growth10').innerHTML=values.length?'<svg viewBox="0 0 350 110" style="width:100%;font-size:10px;fill:currentColor" role="img" aria-label="同一观测量的公开与留区技能分">'+
  '<path stroke="currentColor" opacity=".4" stroke-dasharray="3 3" d="M31,'+y(0)+'H340"/>'+
  '<text x="2" y="14">'+fmt(roof,1)+'</text><text x="2" y="91">'+fmt(floor,1)+'</text>'+
  '<text x="28" y="105">D'+Number(rows[0].end)+'</text><text text-anchor="end" x="340" y="105">D'+Number(rows.at(-1).end)+'</text>'+
  series('public','#56c8bc')+series('hold','#ebb954')+'</svg>':'<small>暂无可计算的前瞻技能分。</small>'
 const path=procedures?.slice(-10)||[]
 const region=$('lineage10')
 region.replaceChildren(...path.slice().reverse().map(p=>{
  const node=document.createElement('article'),tm=document.createElement('time')
  tm.textContent='D'+p.day
  const from=p.parent?'#'+p.parent+' → ':''
  node.append(tm,from+'#'+p.id+' · '+p.policy+' · '+p.windows.length+' 段 · 复测效用 '+fmt(p.utility,3))
  const entry=obs.book.paths.find(a=>a.id===p.id)
  if(entry){
   const b=document.createElement('button')
   b.textContent='证据'
   b.onclick=()=>{
    if(!obs.book.paths.some(a=>a.id===p.id)){say('方法已归档');return}
    switchTab(9);$('methodVersion').value=p.id;renderMethods()
   }
   node.append(b)
  }
  return node
 }))
 if(!path.length)region.textContent='尚无示踪程序。'
}
async function readOlder10(latest){
 const h=latest?perf9.health.tail:olderSegment10,token=growthEpoch10
 check(h,'尚无已提交的归档，请先保存进度')
 const r=await command9('archive',{h,summary:true})
 if(token!==growthEpoch10)return
 olderSegment10=r.prev;$('historyPrev10').disabled=!r.prev
 const counts={}
 for(const [k,n] of r.counts)counts[k]=(counts[k]||0)+n
 $('historyRange10').textContent='归档 D'+r.start+'–'+r.end+' · '+Object.entries(counts).map(([k,n])=>k+' × '+n).join(' · ')
 const metric=x=>Number.isFinite(x)?fmt(x,4):'—'
 const entries=r.logs.sort((a,b)=>b.d-a.d).map(p=>{
  const row=document.createElement('article'),at=document.createElement('time')
  at.textContent='D'+p.d
  const text=p.k==='papers'?'#'+p.id+' · '+pretty(p.topic)+' · '+p.status+' · 公开 / 留区 '+metric(p.train)+' / '+metric(p.check):
   p.k==='models'?'冻结于 D'+p.origin+' · +'+p.dt+' 日 · 水分误差 / 保持 '+metric(p.rmse)+' / '+metric(p.base):
   p.k==='procedures'?(p.parent?'#'+p.parent+' → ':'')+'方法 #'+p.id+' · '+p.policy+' · 效用 '+metric(p.utility):
   '示踪 #'+p.id+' · '+p.policy+' · 偏差 '+metric(p.loss)+' · 成本 '+(p.cost??'未记录')
  row.append(at,text)
  return row
 })
 $('historyList10').replaceChildren(...entries)
 if(!entries.length)$('historyList10').textContent='本段不含论文、预测、示踪或方法记录。'
}
