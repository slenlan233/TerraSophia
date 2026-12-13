'use strict'
const sum=a=>a.reduce((v,k)=>v+k,0),mean=a=>sum(a)/Math.max(1,a.length)
const sq=x=>x*x,fmt=(x,d=4)=>x==null||!Number.isFinite(x)?'—':String(+x.toFixed(d))
function moment(a){let m=mean(a);return {m,sd:Math.sqrt(mean(a.map(v=>sq(v-m))))}}
function corr(a,b){
 const x=mean(a),y=mean(b);let c=0,s=0,t=0
 for(let i=0;i<a.length;i++){c+=(a[i]-x)*(b[i]-y);s+=sq(a[i]-x);t+=sq(b[i]-y)}
 return c/Math.sqrt(1e-23+s*t)
}
const pretty=k=>k.startsWith('phi')?'Ψ'+k.slice(3):k.startsWith('nb_')?'邻均'+pretty(k.slice(3)):k.startsWith('lag_')?'昨日'+pretty(k.slice(4)):k.startsWith('pre_')?'τ−2 '+pretty(k.slice(4)):labels[k]||k
function termValue(t,x){
 if(typeof t==='string')return x[t]??0
 if(t.op==='ref')return predict(t.model,t.global?(x.regional||x):x)
 const a=termValue(t.a,x),b=t.b?termValue(t.b,x):t.v
 switch(t.op){
  case 'mul':return a*b
  case 'sub':return a-b
  case 'hinge':return Math.max(0,a-b)
  case 'step':return +(a>b)
  case 'sin':return Math.sin(TAU*a/t.v)
  case 'cos':return Math.cos(TAU*a/t.v)
 }
}
function termText(t){
 if(typeof t==='string')return pretty(t)
 if(t.op==='ref')return '预测 #'+t.id
 const a=termText(t.a),b=t.b?termText(t.b):fmt(t.v,3)
 return ({mul:'('+a+' × '+b+')',sub:'('+a+' − '+b+')',hinge:'max(0, '+a+' − '+b+')',step:'['+a+' > '+b+']',sin:'sin(2πt/'+b+')',cos:'cos(2πt/'+b+')'})[t.op]
}
function treeVal(node,x){return node.k?treeVal(x[node.k]<node.v?node.lo:node.hi,x):node.y}
function predict(m,x){
 if(m.ast!=null){const v=expr(m.ast,x);return m.binary?clamp(v):v}
 if(m.tree)return treeVal(m.tree,x)
 let v=m.c+(m.offset?x[m.offset]:0)
 for(let i=0;i<m.terms.length;i++)v+=m.beta[i]*termValue(m.terms[i],x)
 return m.binary?clamp(v):v
}
function treeText(t){return t.k?'若 '+pretty(t.k)+' < '+fmt(t.v,3)+' 则 ('+treeText(t.lo)+') 否则 ('+treeText(t.hi)+')':fmt(t.y,2)}
function formula(m){
 if(m.ast!=null)return renderExpr(m.ast)
 if(m.tree)return treeText(m.tree)
 return (m.offset?pretty(m.offset)+(m.c<0?' − ':' + '):'')+fmt(m.offset?Math.abs(m.c):m.c,5)+m.terms.map((t,j)=>(m.beta[j]<0?' − ':' + ')+(Math.abs(m.beta[j])<.00001?Math.abs(m.beta[j]).toExponential(2):fmt(Math.abs(m.beta[j]),5))+'·'+termText(t)).join('')
}
function fitOLS(cols,y){
 const n=cols.length,ym=mean(y),mx=cols.map(mean),mat=[]
 const dot=(u,v,a,b)=>{let s=0;for(let i=0;i<u.length;i++)s+=(u[i]-a)*(v[i]-b);return s}
 for(let i=0;i<n;i++){
  const row=cols.map((b,j)=>dot(cols[i],b,mx[i],mx[j]))
  row[i]+=1e-9*(1+row[i]);row.push(dot(cols[i],y,mx[i],ym));mat.push(row)
 }
 for(let k=0;k<n;k++){
  const u=mat[k],diag=u[k]
  for(let j=k;j<=n;j++)u[j]/=diag
  for(let i=0;i<n;i++)if(i!==k){const a=mat[i][k];for(let j=k;j<=n;j++)mat[i][j]-=a*u[j]}
 }
 const beta=mat.map(row=>row[n]);return {beta,c:ym-sum(mx.map((v,i)=>v*beta[i]))}
}
// CART split points are midpoints of observed values, not generator thresholds.
function cart(rows,keys,depth){
 const base=mean(rows.map(r=>r.y)),leaf={y:(base*rows.length+.5)/(rows.length+1)}
 if(!depth||base===0||base===1||rows.length<12)return leaf
 let best=0,split
 for(const k of keys){
  const a=rows.slice().sort((v,u)=>v.x[k]-u.x[k])
  let n=0
  for(let j=1;j<a.length;j++){
   n+=a[j-1].y
   if(j<4||a.length-j<4||a[j-1].x[k]===a[j].x[k])continue
   const gain=sq(n-j*base)*a.length/(j*(a.length-j))
   if(gain>best){best=gain;split={k,v:(a[j-1].x[k]+a[j].x[k])/2}}
  }
 }
 if(!split||best<.48)return leaf
 const l=[],h=[];for(let r of rows)(r.x[split.k]<split.v?l:h).push(r)
 return {...split,lo:cart(l,keys,depth-1),hi:cart(h,keys,depth-1)}
}
function countTree(t){return t.k?1+countTree(t.lo)+countTree(t.hi):0}
function losses(m,rows){return rows.map(r=>sq(predict(m,r.x)-r.y))}
function rankModels(ms,valid){
 const scale=moment(valid.map(r=>r.y)).sd**2+1e-10
 for(const m of ms){
  m.err=mean(losses(m,valid))
  m.rank=Math.log(1e-10+m.err/scale)+m.cost*1.4/Math.max(15,valid.length)
 }
 ms.sort((a,b)=>a.rank-b.rank)
 const top=ms.slice(0,4),p=top.map(m=>Math.exp(-clamp((m.rank-top[0].rank)*3,0,50)))
 top.forEach((m,i)=>m.weight=p[i]/sum(p))
 return top
}
function refIds(m){
 const ids=new Set()
 function visit(t){
  if(!t||typeof t==='string')return
  if(t.op==='ref')ids.add(t.id)
  else{visit(t.a);visit(t.b)}
 }
 m.terms.forEach(visit);return [...ids]
}
function search(rows,{level=0,offset=null,binary=false,refs=[],periodic=false,exclude=[],interventions=[],maxTerms=4}={}){
 const cut=Math.floor(rows.length*.76),train=rows.slice(0,cut),valid=rows.slice(cut)
 const keys=Object.keys(train[0].x).filter(k=>typeof train[0].x[k]==='number'&&!exclude.includes(k)&&(!k.includes('_')||level>0||periodic))
 // Reused intervention pairs never enter the chronological validation slice.
 for(const row of interventions)train.push(row)
 const y=train.map(r=>r.y-(offset?r.x[offset]:0)),ms=[]
 const make=(terms,extra={})=>{
  const cols=terms.map(t=>train.map(r=>termValue(t,r.x)))
  const m={terms,...fitOLS(cols,y),cost:1+terms.length+terms.filter(t=>typeof t!=='string').length*.75,binary,offset,...extra}
  ms.push(m);return m
 }
 make([])
 if(periodic&&train.length>=16){
  const periods=[]
  for(let d=3;d<=Math.min(76,train.length*.75);d+=.25){
   const m=make([{op:'sin',a:'day',v:d},{op:'cos',a:'day',v:d}],{period:d})
   periods.push([m,mean(losses(m,train))]);ms.pop()
  }
  periods.sort((a,b)=>a[1]-b[1])
  const admitted=[]
  for(const [m] of periods){
   if(admitted.every(v=>Math.abs(v-m.period)>.7)){ms.push(m);admitted.push(m.period)}
   if(admitted.length===3)break
  }
  // Sequential spectral search. Fit the second oscillation to the residual.
  if(train.length>=36){
   const main=periods[0][0],res=train.map(r=>r.y-predict(main,r.x))
   let best=Infinity,chosen
   for(let d=3;d<=Math.min(96,train.length*.95);d+=.25){
    if(Math.abs(d-main.period)<.8)continue
    const pair=['sin','cos'].map(op=>({op,a:'day',v:d}))
    const cols=pair.map(t=>train.map(r=>termValue(t,r.x)))
    const sub={...fitOLS(cols,res),terms:pair}
    const err=sum(train.map((r,j)=>sq(predict(sub,r.x)-res[j])))
    if(err<best){best=err;chosen=pair}
   }
   if(chosen)make([...main.terms,...chosen],{period:main.period,secondary:chosen[0].v})
  }
 }
 const ranked=keys.map(k=>({k,r:Math.abs(corr(train.map(r=>r.x[k]),y))})).sort((a,b)=>b.r-a.r)
 const pool=keys.slice(),strong=ranked.slice(0,8).map(z=>z.k)
 if(level>0){
  for(const k of strong){
   pool.push({op:'mul',a:k,b:k})
   const values=train.map(r=>r.x[k]).sort((a,b)=>a-b)
   for(const q of [.2,.5,.8])pool.push({op:'hinge',a:k,v:values[Math.floor(values.length*q)]})
   if(level>=2)for(const l of strong)if(l>k)pool.push({op:'mul',a:k,b:l})
  }
  for(const k of keys)if(keys.includes('nb_'+k))pool.push({op:'sub',a:'nb_'+k,b:k})
  for(const k of keys)if(keys.includes('lag_'+k))pool.push({op:'sub',a:k,b:'lag_'+k})
 }
 // Compare a forecast from an earlier study with today's observations.
 // Only expose the best few derived contrasts to the fit, chosen on training rows.
 for(const ref of refs){
  const t={op:'ref',id:ref.id,model:ref.model,global:!!ref.global}
  pool.push(t)
  const pred=train.map(r=>termValue(t,r.x)),sub=[]
  for(const k of keys.filter(k=>k!=='day'&&!k.includes('_'))){
   const delta=train.map((r,i)=>pred[i]-r.x[k])
   const binaryDelta=delta.map(v=>+(v>0))
   if(binaryDelta.every(v=>v===binaryDelta[0]))continue
   const diff={op:'sub',a:t,b:k}
   sub.push({expr:{op:'step',a:diff,v:0},score:Math.abs(corr(binaryDelta,y))})
   sub.push({expr:{op:'hinge',a:diff,v:0},score:Math.abs(corr(delta.map(v=>Math.max(0,v)),y))})
  }
  sub.sort((a,b)=>b.score-a.score)
  for(const v of sub.slice(0,4))if(v.score>.04){pool.push(v.expr);make([v.expr])}
 }
 const columns=pool.map(t=>({t,z:train.map(r=>termValue(t,r.x))}))
 let residual=y,chosen=[]
 for(let pass=0;pass<maxTerms&&columns.length;pass++){
  let score=0,index=-1
  for(let j=0;j<columns.length;j++){
   let gain=Math.abs(corr(columns[j].z,residual))
   if(gain>score){score=gain;index=j}
  }
  if(index<0||score<.012)break
  chosen.push(columns.splice(index,1)[0].t)
  const m=make(chosen.slice())
  residual=train.map(r=>r.y-predict(m,r.x))
  if(mean(residual.map(sq))<1e-14)break
 }
 if(binary)for(let depth=1;depth<=Math.min(4,level+2);depth++){
  const tree=cart(train,keys,depth)
  if(tree.k)ms.push({tree,cost:countTree(tree)*2,binary,terms:[]})
 }
 return rankModels(ms,valid)
}
function metric(samples,binary){
 if(!samples.length)return null
 const err=mean(samples.map(a=>sq(a.p-a.y))),naive=mean(samples.map(a=>sq(a.base-a.y)))
 const out={n:samples.length,rmse:Math.sqrt(err),base:Math.sqrt(naive),skill:naive>1e-12?1-err/naive:null}
 if(binary){
  const pos=samples.filter(a=>a.y===1),neg=samples.filter(a=>a.y===0)
  out.brier=err;out.bal=pos.length&&neg.length?.5*(mean(pos.map(a=>+(a.p>=.5)))+mean(neg.map(a=>+(a.p<.5)))):null
 }
 return out
}
