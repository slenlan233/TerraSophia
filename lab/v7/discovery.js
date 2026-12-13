'use strict'
// No date, geography, human thresholds or generator identifiers in the clustering input.
const signals=['temp','air','light','m','g','f','humid','snow','leaf','rain','pressure']
function nearest(x,centers){
 let id=-1,loss=Infinity
 centers.forEach((c,j)=>{let d=0;for(let i=0;i<x.length;i++)d+=sq(x[i]-c[i]);if(d<loss){loss=d;id=j}})
 return id
}
function clusterVectors(X,k){
 const centers=[X[0].slice()]
 while(centers.length<k){
  let max=-1,next
  for(const x of X){
   const c=centers[nearest(x,centers)],d=sum(x.map((v,i)=>sq(v-c[i])))
   if(d>max){max=d;next=x}
  }
  centers.push(next.slice())
 }
 for(let pass=0;pass<13;pass++){
  const means=centers.map(c=>c.map(()=>0)),n=centers.map(()=>0)
  for(const x of X){const j=nearest(x,centers);n[j]++;for(let i=0;i<x.length;i++)means[j][i]+=x[i]}
  for(let j=0;j<k;j++)if(n[j])centers[j]=means[j].map(v=>v/n[j])
 }
 return centers
}
const encodeState=(x,m)=>signals.map((k,j)=>clamp((x[k]-m.mu[j])/m.sd[j],-4,4))
const stateId=(x,m)=>nearest(encodeState(x,m),m.centers)
function states(frames){
 const samples=[],h=4
 for(let t=0;t<frames.length-h;t++)for(let j=0;j<frames[t].local.length;j+=2){
  const a=frames[t].local[j],b=frames[t+h].local[j]
  samples.push({t,a,y:['m','temp','g','leaf'].map(k=>b[k]-a[k])})
 }
 const t0=Math.floor(frames.length*.57),t1=Math.floor(frames.length*.78)
 const train=samples.filter(r=>r.t+h<t0),valid=samples.filter(r=>r.t>=t0&&r.t+h<t1),test=samples.filter(r=>r.t>=t1)
 const moments=signals.map(k=>moment(train.map(r=>r.a[k])))
 const m={mu:moments.map(v=>v.m),sd:moments.map(v=>v.sd||1)}
 const X=train.map(r=>encodeState(r.a,m))
 const sd=train[0].y.map((_,i)=>Math.max(.012,moment(train.map(r=>r.y[i])).sd))
 const candidates=[]
 for(let k=1;k<=5;k++){
  const centers=clusterVectors(X,k),bins=centers.map(()=>[])
  train.forEach((r,j)=>bins[nearest(X[j],centers)].push(r))
  if(bins.some(b=>b.length<train.length*.035))continue
  const means=bins.map(b=>sd.map((_,j)=>mean(b.map(r=>r.y[j]))))
  const loss=rows=>mean(rows.map(r=>{
   const y=means[nearest(encodeState(r.a,m),centers)]
   return mean(y.map((u,i)=>sq((r.y[i]-u)/sd[i])))
  }))
  const score=loss(valid)
  candidates.push({k,centers,means,score,penalty:score*(1+.018*k),audit:()=>loss(test)})
 }
 const chosen=candidates.slice(1).sort((a,b)=>a.penalty-b.penalty)[0]||candidates[0]
 const gain=1-chosen.audit()/(candidates[0].audit()+1e-10)
 const passed=chosen.k>1&&chosen.penalty<candidates[0].penalty&&gain>.025
 const model={...m,centers:chosen.centers,means:chosen.means,k:chosen.k,passed,gain,validation:chosen.score,baseline:candidates[0].score,n:test.length}
 const timeline=frames.map(f=>{
  const counts=chosen.centers.map(()=>0)
  for(const x of f.local)counts[stateId(x,model)]++
  return counts.indexOf(Math.max(...counts))
 })
 const series=frames.map(f=>mean(f.local.map(x=>x.temp)))
 let period=null,c=.48
 for(let p=10;p<=series.length*.58;p++){
  const v=corr(series.slice(p),series.slice(0,-p))
  if(v>c&&v>corr(series.slice(p-1),series.slice(0,-p+1))&&v>=corr(series.slice(p+1),series.slice(0,-p-1))){period=p;c=v}
 }
 return {...model,timeline,period,correlation:period?c:null,day:frames.at(-1).day}
}
// Time-scale and latent memory search on public station data. Latent stores are proxies.
function memoryStudy(frames){
 const results=[]
 for(const k of ['m','leaf','g','temp'])for(const radius of [1,6]){
  const rows=[]
  for(let i=0;i<frames[0].local.length;i+=radius){
   const path=frames.map(f=>{
    const sites=f.local.slice(i,i+radius)
    return Object.fromEntries([k,'rain','temp','light','m'].map(b=>[b,mean(sites.map(x=>x[b]))]))
   })
   const acc={}
   for(let t=0;t<path.length-3;t++){
    const x=path[t],mem={}
    for(const b of ['rain','temp','light','m'])for(const tau of [3,9,27]){
     const id=b+'_'+tau
     mem[id]=acc[id]=(acc[id]??x[b])*Math.exp(-1/tau)+x[b]*(1-Math.exp(-1/tau))
    }
    rows.push({t,y:path[t+3][k]-x[k],x,mem})
   }
  }
  const a=frames.length*.56,b=frames.length*.77
  const train=rows.filter(r=>r.t+3<a),tune=rows.filter(r=>r.t>=a&&r.t+3<b),audit=rows.filter(r=>r.t>=b)
  const keys=Object.keys(train[0].x)
  const fit=id=>{
   const input=r=>keys.map(j=>r.x[j]).concat(id?[r.mem[id]]:[])
   const cols=train.map(input),model=fitOLS(cols[0].map((_,j)=>cols.map(x=>x[j])),train.map(r=>r.y))
   const error=rows=>mean(rows.map(r=>sq(r.y-model.c-sum(input(r).map((x,j)=>x*model.beta[j])))))
   return {id,model,validation:error(tune),audit:()=>error(audit)}
  }
  const base=fit(null),best=Object.keys(train[0].mem).map(fit).sort((u,v)=>u.validation-v.validation)[0]
  const err=base.audit(),loss=best.audit()
  results.push({k,radius,keys,id:best.id,model:best.model,gain:err>1e-10?1-loss/err:null,validationGain:1-best.validation/(base.validation+1e-12),rmse:Math.sqrt(loss),base:Math.sqrt(err)})
 }
 return results
}
// Dimension vectors are represented by sorted products of elementary symbols.
const units={temp:'K',air:'K',rain:'mm/d',light:'MJ/m²/d',pressure:'hPa',wind:'m/s',soil:'mm',pool:'mm',ice:'mm',q:'mm',cloud:'mm',evap:'mm/d',drain:'mm/d',day:'d'}
function dimension(t){
 if(typeof t==='number')return ''
 if(typeof t==='string')return units[t.replace(/^(lag_|nb_)/,'')]||''
 const [op,a,b,c]=t,l=dimension(a),r=b==null?'':dimension(b)
 if(op==='mul')return [l,r].filter(Boolean).sort().join('·')
 if(op==='div')return l===r?'':l+'/'+r
 if(op==='if'){check(r===dimension(c)&&!l,'分支量纲不一致');return r}
 if(['abs','neg'].includes(op))return l
 if(['sin','cos','log1p','sqrt','or','and'].includes(op))check(!l&&!r,'需要无量纲输入')
 else check(l===r,'相加或比较的量纲不一致')
 return op==='gt'?'':l
}
// Nested expression beam. Coefficients carry target units / feature units.
function beamLaw(frames,k,strict=true){
 const rows=toRows(frames.slice(-30),k).filter((_,j)=>j%3===0)
 const n=Math.floor(rows.length*.65),v=Math.floor(rows.length*.83),train=rows.slice(0,n)
 const y=train.map(r=>r.y-r.x[k])
 const leaves=['temp','m','g','f','light','rain','leaf','humid','air','s','pressure','nb_m','nb_temp','nb_g','lag_m','lag_temp','wind','snow']
 let tried=0,rejected=0
 const seen=new Set(),pool=[]
 function offer(ast){
  const key=JSON.stringify(ast)
  if(seen.has(key))return
  seen.add(key)
  try{if(strict)dimension(ast)}catch{rejected++;return}
  const z=train.map(r=>expr(ast,r.x)),score=Math.abs(corr(z,y))
  tried++
  if(score>.001)pool.push({ast,z,score})
 }
 leaves.forEach(offer)
 for(let depth=0;depth<2;depth++){
  const beam=depth?pool.sort((a,b)=>b.score-a.score).slice(0,7):leaves.map(ast=>({ast}))
  for(const {ast} of beam)for(const b of leaves)for(const op of ['sub','mul'])offer([op,ast,b])
 }
 let residual=y,chosen=[],models=[]
 for(let j=0;j<3&&pool.length;j++){
  for(const r of pool)r.weight=Math.abs(corr(r.z,residual))
  pool.sort((a,b)=>b.weight-a.weight)
  chosen.push(pool.shift())
  const m=fitOLS(chosen.map(t=>t.z),y)
  const rhs=chosen.reduce((t,z,i)=>['add',t,['mul',m.beta[i],z.ast]],m.c)
  const ast=['add',k,rhs]
  try{validateExpr(ast,Object.keys(train[0].x))}catch{continue}
  residual=train.map(r=>r.y-expr(ast,r.x))
  models.push({ast,valid:mean(rows.slice(n,v).map(r=>sq(r.y-expr(ast,r.x)))),units:chosen.map(z=>strict?dimension(z.ast):null)})
 }
 const best=models.sort((a,b)=>a.valid-b.valid)[0]
 if(!best)return null
 const test=rows.slice(v)
 return {...best,k,tried,rejected,strict,metric:metric(test.map(r=>({p:expr(best.ast,r.x),base:r.x[k],y:r.y})))}
}

// Virtual one-cell lysimeters: same column integrator, no lateral neighbors, selectable air exchange.
// Access is restricted to the returned instrument traces. No access to the budget ledger.
function columnReadings(w,sealed=true){
 const r=rng(42768+w.day),rows=[]
 for(let run=0;run<16;run++){
  const source=stationIds(w)[run],c=Object.create(World.prototype)
  Object.assign(c,{day:Math.floor(r()*270),W:1,H:1,N:1,land:[0],seed:w.seed,mode:w.mode,preset:w.preset,sub:w.sub,
   sealed,feedback:w.feedback,flatHeat:w.flatHeat,law:w.law,geo:{},a:{}})
  for(const k in w.geo)c.geo[k]=[w.geo[k][source]]
  for(const k of fields)c.a[k]=[w.a[k][source]]
  const a=c.a
  a.temp[0]=a.air[0]=r()*35-10;a.pool[0]=r()*65;a.ice[0]=r()*25;a.q[0]=r()*36;a.cloud[0]=r()*9
  a.ground[0]=r()*240;a.deep[0]=r()*165;a.soil[0]=r()*c.geo.cap[0]
  derived(c,0)
  const read=()=>Object.fromEntries(['soil','pool','deep','ground','ice','cloud','q','temp','g'].map(k=>[k,a[k][0]]))
  for(let j=0;j<5;j++){
   const before=read();integrate(c);c.day++;rows.push({run,before,after:read()})
  }
 }
 return rows
}
function invariantSearch(rows){
 const keys=Object.keys(rows[0].before),diff=rows.map(({before,after})=>keys.map(k=>after[k]-before[k]))
 const split=Math.floor(diff.length*.7/5)*5
 const energy=keys.map((_,i)=>sum(diff.slice(0,split).map(d=>sq(d[i]))))
 let best=null,count=0
 for(let j=1;j<3**keys.length;j++){
  let code=j
  const c=keys.map(()=>{const z=code%3;code=Math.floor(code/3);return z===2?-1:z})
  if(c.find(v=>v)!==1||c.filter(Boolean).length<2||c.some((z,i)=>z&&energy[i]<1e-6))continue
  count++
  const denom=sum(c.map((z,i)=>z*z*energy[i]))
  const loss=d=>{let v=0;for(let i=0;i<c.length;i++)v+=c[i]*d[i];return v*v}
  const score=sum(diff.slice(0,split).map(loss))/denom
  if(!best||score<best.score)best={c,score,rmse:Math.sqrt(mean(diff.slice(split).map(loss)))}
 }
 if(!best)return null
 const {c,score,rmse}=best
 return {keys,c,count,score,rmse,passed:score<1e-10&&rmse<1e-6,formula:keys.map((k,i)=>c[i]?(c[i]<0?'− ':'+ ')+pretty(k):'').filter(Boolean).join(' ').slice(2)}
}
function inquiry(lab,w){
 check(lab.frames.length>=32,'至少需要 32 帧观测')
 const b=lab.book,macro=states(lab.frames),memory=memoryStudy(lab.frames)
 const rank=detect(lab.frames,b.papers,b).filter(v=>twinKeys.includes(v.k))
 const k=rank[0]?.k||'m'
 const law=beamLaw(lab.frames,k)
 const invariant=b.campaigns[0]?.invariant||{closed:invariantSearch(columnReadings(w)),open:invariantSearch(columnReadings(w,false))}
 const report={day:w.day,macro,memory,law,invariant}
 b.campaigns=[...b.campaigns.slice(-15),report]
 b.notes.push({day:w.day,text:'划分 '+macro.k+' 类，四日变化误差降幅 '+pct(macro.gain)+' · '+(macro.passed?'加入候选特征':'暂不复用')})
 return report
}
