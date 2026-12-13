'use strict'
// Bounded semantic index. No references to held sites, hidden states, receipts or the audit ledger.
function memory10(book){
 return book.memory??={cards:[],projects:[],retrieved:0,seen:0,examined:0,uses:0,shifts:0,latest:[],counterexamples:[],invalid:[]}
}
// Return false positives rather than resurrecting an invalid model beyond the exact id window.
function rejected10(m,id){
 if(m.invalid.includes(id))return true
 return !!(m.retired?.[(id>>>5)&4095]&(1<<(id&31)))
}
function catalog10(b,p,cutoff,disk=false){
 if(!p||!topics.includes(p.k)||!Number.isSafeInteger(p.id)||!Number.isSafeInteger(p.end)||p.end>cutoff||!p.model||!Array.isArray(p.deps))return
 const m=memory10(b)
 if(p.stale||rejected10(m,p.id)||p.deps.some(id=>rejected10(m,id)))return
 if(m.cards.some(q=>q.id===p.id))return
 if(p.status!=='支持'||p.test?.failed){
  if(!m.counterexamples.some(x=>x.id===p.id))m.counterexamples=[...m.counterexamples.slice(-23),{id:p.id,k:p.k,end:p.end,skill:p.public?.skill}]
  return
 }
 const signature=formula(p.model),unit=unitMap[p.k]||'one'
 const card={id:p.id,k:p.k,unit,signature,end:p.end,model:structuredClone(p.model),deps:p.deps.slice(),score:p.public?.skill??0,disk,count:1}
 const match=m.cards.find(c=>c.k===p.k&&c.signature===signature&&JSON.stringify(c.model)===JSON.stringify(card.model))
 if(match){match.count++;return}
 m.cards.push(card);m.seen++
 // Retain a small diverse set of high scoring models, the last two and a long baseline per target.
 const group=m.cards.filter(q=>q.k===card.k).sort((a,b)=>a.end-b.end)
 if(group.length>6){
  const drop=group.slice(1,-2).sort((a,b)=>a.score-b.score)[0]
  m.cards.splice(m.cards.indexOf(drop),1)
 }
}
function retire10(b,id){
 const m=memory10(b),bad=new Set([id])
 for(let n=0;n<=m.cards.length+b.papers.length;n++){
  const size=bad.size
  for(const p of [...m.cards,...b.papers])if(p.deps.some(i=>bad.has(i))){bad.add(p.id);p.stale=true}
  if(size===bad.size)break
 }
 m.cards=m.cards.filter(x=>!bad.has(x.id))
 m.retired??=new Uint32Array(4096)
 for(const id of [...m.invalid,...bad])m.retired[(id>>>5)&4095]|=1<<(id&31)
 m.invalid=[...new Set([...m.invalid,...bad])].slice(-512)
}
function publicMemory10(lab,topic){
 const day=lab.frames.at(-1).day,m=memory10(lab.book)
 return m.cards.filter(c=>c.k===topic&&c.end<=day&&c.unit===(unitMap[topic]||'one')&&!rejected10(m,c.id)&&!c.deps.some(i=>rejected10(m,i))).map(c=>structuredClone(c))
}
// A cursor belongs to a saved branch. Only the host supplies the tail. No evaluator key in the request.
async function recall10(o,tail,read,count=1){
 const b=o.book,day=o.frames.at(-1).day,m=memory10(b)
 if(!tail||!inRange(count,1,8)||!o.cursor10&&tail===m.complete)return 0
 if(!o.cursor10)m.start=tail
 let h=o.cursor10??tail,found=0
 for(let n=0;n<count&&h&&h!==m.complete;n++){
  const {rows,prev}=await read(h)
  for(const row of rows)if(row.day<=day&&row.type==='papers'){
   for(const p of row.items){
    if(!(p.id<=b.seq&&p.end<=day)||b.papers.some(q=>q.id===p.id))continue
    catalog10(b,p,day,true);found++
   }
  }
  h=prev;m.examined++
 }
 if(!h||h===m.complete){m.complete=m.start??tail;h=null}
 o.cursor10=h||null
 m.retrieved+=found
 return found
}
async function recallBrowser10(o,tail){
 if(!tail)return
 const db=await vaultDB()
 try{
  await recall10(o,tail,async h=>{
   const page=await db10(db,'archive',h)
   check(page&&await sha10(page)===h,'科研冷档校验失败')
   return decodeCold10(page)
  })
 }finally{db.close()}
}
function compareOld10(fit,k,frames,cards){
 if(!cards?.length)return fit
 const rows=toRows(frames.slice(-7),k)
 if(!rows.length)return fit
 const err=model=>mean(losses(model,rows))
 const base=err(fit.models[0])
 const eligible=[]
 for(const c of cards)try{
  if(c.end>=frames.at(-7).day)continue
  const mse=err(c.model)
  if(Number.isFinite(mse))eligible.push({c,mse})
 }catch{}
 eligible.sort((a,b)=>a.mse-b.mse||a.c.id-b.c.id)
 if(!eligible.length)return fit
 const {c,mse}=eligible[0],used=mse+1e-13<base*.98
 fit.recall={origin:c.id,day:c.end,unit:c.unit,k,used,base,mse,n:rows.length,cutoff:frames.at(-1).day}
 if(used){fit.models.unshift({...c.model,err:mse});fit.ablated=null}
 return fit
}
// Construct a follow-up from public residuals only. Correlated drivers are hypotheses.
function question10(lab,p){
 const b=lab.book,m=memory10(b),index=new Map(lab.frames.slice(-7).map(f=>[f.day,f]))
 const rows=p.publicRows.map(v=>({x:v.i===null?index.get(v.day-1)?.global:index.get(v.day-1)?.local[lab.ids.indexOf(v.i)],e:v.y-v.p})).filter(r=>r.x)
 if(!rows.length)return
 const r=moment(rows.map(x=>x.e)),options=[]
 for(const k of topics)if(k!==p.k&&rows.every(a=>Number.isFinite(a.x[k]))){
  const a=moment(rows.map(v=>v.x[k]))
  if(a.sd<1e-9||r.sd<1e-9)continue
  const corr=mean(rows.map(v=>(v.e-r.m)*(v.x[k]-a.m)))/(a.sd*r.sd)
  if(Number.isFinite(corr))options.push({k,corr})
 }
 const candidate=options.sort((a,b)=>Math.abs(b.corr)-Math.abs(a.corr))[0]
 for(const old of m.projects.filter(a=>a.child===p.k&&a.state==='open')){
  old.state=p.status==='支持'?'supported':'unresolved';old.follow=p.id
 }
 if(!candidate||Math.abs(candidate.corr)<.15||p.public.skill>.65)return
 const root=m.projects.findLast(a=>a.parent===p.k&&a.child===candidate.k)
 if(root?.state==='open')return
 const item={paper:p.id,parent:p.k,child:candidate.k,corr:candidate.corr,day:p.end,state:'open',prior:root?.paper}
 m.projects.push(item)
 if(m.projects.length>48){const q=m.projects.shift();(lab.cold??=[]).push({day:p.end,type:'questions',items:[q]});b.counter.questions=(b.counter.questions||0)+1}
}
function chooseInquiry10(b,rank,day){
 const active=b.memory?.projects?.filter(x=>x.state==='open')||[]
 return rank.map(q=>{
  const parent=active.findLast(a=>a.child===q.k)
  const extra=parent?1+Math.abs(parent.corr)*Math.min(2,(day-parent.day+5)/12):1
  return {...q,score:q.score*extra,parent:parent?.paper}
 }).sort((a,b)=>b.score-a.score)
}
function fitPayload10(lab,k){
 return {k,frames:lab.frames.slice(globalTarget(k)?-96:-22),papers:lab.book.papers.map(({k,id,test,model,stale,status,deps,dose})=>({k,id,test:test&&{failed:test.failed,training:test.training},model,stale,status,deps,dose})),cards:publicMemory10(lab,k),methods:lab.book.methods}
}
function solveFit10({k,frames,papers,cards,methods}){
 return compareOld10(learn(frames,k,papers,null,methods),k,frames,cards)
}
function cancelFit10(lab,reason){
 const f=lab.fit10
 if(!f)return
 lab.book.notes.push({day:lab.frames.at(-1).day,k:f.k,text:reason})
 // Credits are reserved, never charged until commit.
 lab.fit10=null
}
function commitFit10(lab,fit){
 const f=lab.fit10
 check(f&&fit.day===f.cutoff&&fit.k===f.k&&lab.book.seq===f.version&&!lab.pending,'过期计算，不可提交')
 const before=lab.book.spent,credit=lab.credit.balance,seq=lab.book.seq,charges={...lab.book.charges}
 lab.fit10=null
 try{
  lab.charge(6,'plan_research')
  lab.register(f.k,null,fit)
  lab.pending.inputDay=f.cutoff;lab.pending.submitDay=f.cutoff
  lab.pending.commitDay=lab.frames.at(-1).day;lab.pending.parent=f.parent;lab.revision++
  lab.book.usage.calls++
 }catch(e){
  Object.assign(lab.book,{spent:before,seq,charges});lab.credit.balance=credit
  lab.fit10=f;throw e
 }
}
function reserveFit10(lab,k,parent){
 const day=lab.frames.at(-1).day
 const reserve=globalTarget(k)||lab.limited?6:12
 check(lab.budget-lab.book.spent>=reserve&&!lab.fit10)
 lab.fit10={cutoff:day,release:day+2,k,parent,version:lab.book.seq,reserve,packet:structuredClone(fitPayload10(lab,k))}
 return lab.fit10
}
function labIndependent10(w){
 const z=w.clone()
 z.labClimate=true;z.seed=hash(w.seed^0xb3a4d5^Math.imul(w.day,8849));z.law={...w.law,phase:0}
 z.history=[];z.series=[];z.diagnostics=false
 return z
}
// Physical samples from a restricted western footprint, fixed flank walls and controlled boundary climate.
// Scientific specimens use the identical storage layout and scalar types as the parent.
// Replacing typed arrays with ordinary arrays invalidates hot numerical memory-access paths in V8.
function specimen10(c,w,i){
 c.a=allocate(1)
 for(const k in w.geo)c.geo[k]=w.geo[k].slice(i,i+1)
 for(const k of fields)c.a[k][0]=w.a[k][i]
}
function tile10(w,i){
 check(publicCell(w,i))
 const W=5,N=25,l=clamp(i%w.W-2,0,Math.floor(.72*w.W)-1-W),t=clamp(Math.floor(i/w.W)-2,0,w.H-W)
 const z=Object.create(World.prototype),ids=Array.from({length:N},(_,j)=>l+j%W+w.W*(t+Math.floor(j/W)))
 Object.assign(z,w.config(),{nest:0,W,H:W,N,area:w.area,geo:{},a:allocate(N),origin:t,land:[],day:w.day,animals:[],events:[],history:[],series:[],labClimate:true,seed:hash(i^w.day^0xfa19),law:{...w.law,phase:0},diagnostics:false})
 for(const k in w.geo)z.geo[k]=w.geo[k].constructor.from(ids,j=>w.geo[k][j])
 for(const k of fields)z.a[k].set(ids.map(j=>w.a[k][j]))
 for(let j=0;j<N;j++)if(!z.geo.water[j])z.land.push(j)
 for(const v of w.animals){const index=ids.indexOf(v.i);if(index>=0)z.animals.push({...v,i:index})}
 z.sky=diagnose(z)
 return {z,p:ids.indexOf(i)}
}
