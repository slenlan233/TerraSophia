'use strict'
// The experiment compiler receives a meter and channel labels, never the simulator.
// Learn two relative penalties from past independently remeasured intervals.
// Normalisation removes units and prevents a single very large pulse dominating.
function reviseCosts10(prior){
 const lineage=prior.filter(p=>p.teaching?.length).slice(-12)
 let a=1,b=1
 const rows=lineage.flatMap(p=>p.teaching)
 for(let it=0;it<10;it++){
  let xx=1,xy=1
  for(const [x,z,y] of rows){xx+=x*x;xy+=x*(y-b*z)}
  a=clamp(xy/xx,.08,8)
  let zz=1,zy=1
  for(const [x,z,y] of rows){zz+=z*z;zy+=z*(y-a*x)}
  b=clamp(zy/zz,.08,8)
 }
 return {a,b,n:rows.length,parents:lineage.map(p=>p.id)}
}
function planSequential10(i,read,keys,prior,seed,{fixed=false,random=false,robust=false,cross=false,conserved=false,prefer=1}={}){
 check(keys.length>=2&&keys.length<=12&&new Set(keys).size===keys.length)
 const r=rng(seed),trained=reviseCosts10(fixed||random?[]:prior),records=[],trace=[],hold=[],windows=[],teaching=[]
 const n=keys.length
 let spent=0,tried=0
 function measure(l,h,q,nonce,kind){
  const ops=operationsFor(i,l,h,1,q),p=compileProgram(ops)
  check(spent+p.cost<=76,'超出实验资源')
  const rec=read(ops,nonce)
  check(rec.start===l&&rec.end===h&&rec.before.length===n&&rec.dye.length===n&&rec.cost===p.cost&&Number.isFinite(rec.uncertainty)&&rec.uncertainty>=0)
  for(const col of rec.dye)check(col.length===n&&col.every(Number.isFinite))
  spent+=p.cost
  const row={...rec,...ambiguity(rec),kind}
  if(kind==='comparison')return row
  if(kind==='check')hold.push(row)
  else {records.push(row);windows.push([l,h,1,q])}
  return row
 }
 // Four sentinel intervals become data in the reconstruction, no duplicate counting.
 const pilot=[0,6,12,18].map((l,k)=>measure(l,l+1,.0001,301+k,'pilot'))
 const off=v=>v.dye.flatMap((row,j)=>row.filter((_,k)=>j!==k))
 // Independent aliquots measure the actual sensitivity to temporal aggregation.
 const comparison=[]
 if(cross)for(const l of [0,12]){
  const head=pilot[l/6],tail=measure(l+1,l+2,.002,401+l,'schedule')
  const coarse=measure(l,l+2,.002,620+l,'comparison')
  const first=off(head),second=off(tail),broad=off(coarse)
  const sigma=Math.hypot(head.uncertainty,tail.uncertainty,coarse.uncertainty)
  const excess=sum(first.map((q,j)=>Math.max(0,Math.abs(q+second[j]-broad[j])-2.5*sigma)))
  comparison.push({l,excess,sigma,total:sum(broad),coarse})
 }
 const risk=pilot.map((p,k)=>{
  const a=off(p),b=off(pilot[k+1]||pilot[k-1])
  const variation=sum(a.map((x,j)=>Math.max(0,Math.abs(x-b[j])-2*p.uncertainty)))/12
  const gap=Math.min(p.gap,sum(a))
  // A fine sentinel estimates how much weak flux a coarse instrument could censor.
  const weak=sum(a.filter(x=>x>2.4*p.uncertainty&&x<=2.4*p.uncertainty*20))
  const alias=variation+gap+(cross?comparison[k>>1].excess:0)
  return {weak,alias,sigma:p.uncertainty/p.precision,active:Math.max(1,a.filter(x=>x>3*p.uncertainty).length)}
 })
 const features=(l,h,q)=>{
  const f=risk[Math.floor(l/6)]
  return [f.alias*(h-l-1),f.sigma*f.active*q/(h-l)]
 }
 const price=(l,h,q)=>{const [x,z]=features(l,h,q);const f=risk[Math.floor(l/6)]
  if(!robust)return trained.a*x+trained.b*z
  // A multi-hour endpoint hides subinterval events even when the four sentinels resemble one another.
  const censor=q===.002?f.weak/(h-l):0
  return (trained.a+.25)*prefer*x+trained.b*z+censor+.4*f.alias*sq(h-l-1)
 }
 // Bounded program synthesis. Enumerate stop, extend and change-meter actions
 // between sentinel slots. No loop or expression is supplied to the host by an agent.
 const available=60-spent
 const sampled=new Set(records.map(q=>q.start))
 const dp=Array.from({length:25},()=>Array(45))
 dp[0][0]={loss:0,path:[]}
 for(let l=0;l<24;l++)for(let c=0;c<=available;c++){
  const prev=dp[l][c]
  if(!prev)continue
  if(sampled.has(l)){dp[l+1][c]=prev;continue}
  for(let h=l+1;h<=l+6-l%6;h++)for(const q of [.002,.0001]){
   const cost=c+compileProgram(operationsFor(i,l,h,1,q)).cost
   if(cost>available)continue
   const loss=prev.loss+price(l,h,q)*(h-l);tried++
   if(!dp[h][cost]||loss<dp[h][cost].loss)dp[h][cost]={loss,path:[...prev.path,[l,h,q]]}
  }
 }
 const finalists=dp[24].filter(Boolean).sort((a,b)=>a.loss-b.loss)
 let chosen=finalists[0].path
 const uniform=Array.from({length:24},(_,j)=>j).filter(j=>!sampled.has(j)).map(l=>[l,l+1,!cross&&[5,17].includes(l)?.0001:.002])
 const objective=path=>sum(path.map(([l,h,q])=>price(l,h,q)*(h-l)))
 const branch=robust&&(comparison.some(q=>q.excess>0)||objective(uniform)<=1.15*finalists[0].loss*prefer)
 if(branch)chosen=uniform
 if(fixed||random){
  const free=Array.from({length:24},(_,j)=>j).filter(j=>j%6)
  const fine=new Set(random?[free.splice(Math.floor(20*r()),1)[0],free[Math.floor(19*r())]]:[5,17])
  chosen=[]
  for(let l=1;l<24;l++)if(l%6)chosen.push([l,l+1,fine.has(l)?.0001:.002])
 }
 for(const [l,h,q] of chosen)measure(l,h,q,400+l,'schedule')
 for(let k=0;k<4;k++){
  const f=risk[k],threshold=trained.b*f.sigma*f.active*.002
  trace.push({gap:trained.a*f.alias,threshold})
 }
 windows.sort((a,b)=>a[0]-b[0])
 const parts=records.slice().sort((a,b)=>a.start-b.start)
 let last=0
 for(const v of parts){check(last===v.start);last=v.end}
 check(last===24&&spent<=60)
 const denoise=(x,p)=>x>2.4*p.uncertainty?x:0
 const sustained=pilot[0].dye.map((a,j)=>a.map((_,k)=>pilot.filter(p=>p.dye[j][k]>3*p.uncertainty).length>=2))
 let corrected=0
 function unpackSignal(p){
  return p.dye.map((row,j)=>{
   const edge=row.map((x,k)=>k===j?0:robust&&sustained[j][k]&&x>p.uncertainty?x:denoise(x,p))
   if(robust&&conserved){
    // An independently measured diagonal constrains total departure, not its destinations.
    const release=p.before[j]-row[j],total=sum(edge)
    if(total>3*p.uncertainty&&release>=0&&Math.abs(release-total)<4*p.uncertainty*Math.sqrt(n)){
     const factor=1+.5*(release-total)/total
     for(let k=0;k<n;k++)edge[k]*=factor
     corrected++
    }
   }
   return edge
  })
 }
 const frozen=new Map(parts.map(p=>[p,unpackSignal(p)]))
 const links=[]
 for(let j=0;j<n;j++)for(let k=0;k<n;k++)if(j!==k){
  const value=sum(parts.map(v=>frozen.get(v)[j][k]))
  if(value>0)links.push({from:keys[j],to:keys[k],value})
 }
 // Decisions and predicted fluxes are now frozen. Validation has fresh meter noise.
 const cost=spent,err=[],base=[]
 const hr=rng(hash(seed^92345))
 for(let k=0;k<4;k++){
  const h=k*6+1+Math.floor(hr()*5),p=parts.find(t=>t.start<=h&&h<t.end)
  const v=measure(h,h+1,.0001,900+k,'check'),length=p.end-p.start
  const d=off(p),truth=off(v)
  const estimates=off({dye:frozen.get(p)})
  const errors=truth.map((x,j)=>estimates[j]/length-denoise(x,v))
  err.push(...(robust?errors:truth.map((x,j)=>denoise(d[j],p)/length-x)));base.push(...(robust?truth.map(x=>denoise(x,v)):truth))
  const [x,z]=features(p.start,p.end,p.precision),y=sum(errors.map(Math.abs))
  const scale=Math.max(1e-10,x+z+y)
  teaching.push([x/scale,z/scale,y/scale])
 }
 const loss=sum(err.map(Math.abs))/Math.max(1e-8,sum(base))
 const utility=1-Math.min(2,loss)-.04*spent/76
 const policy=fixed?'fixed24':random?'random24':branch?'hourly':robust?'sentinel':'adaptive'
 const design={kind:'sequential',robust,corrected,conserved,prefer,branch,uniformLoss:objective(uniform),weak:risk.map(p=>p.weak),cross:comparison.map(({l,excess,sigma,total})=>({l,excess,sigma,total})),tried,risks:risk.map(x=>x.alias),trained,windows,loss:sum(chosen.map(([l,h,q])=>price(l,h,q)*(h-l))),runner:finalists[1]?.loss??null}
 const tree=['measure',pilot.map(v=>v.ops),...(cross?[['calibrate',comparison.map(c=>[records.find(r=>r.start===c.l+1).ops,c.coarse.ops])]]:[]),['solve',policy,trained.a,trained.b,...(robust?[['choose',branch,prefer,objective(uniform),finalists[0].loss]]:[])],['collect',chosen],['verify',hold.map(v=>v.ops)]]
 return {keys,policy,records,comparison,links,cost,total:spent,utility,hold,loss,repeatError:rms8(err),trace,tree,design,teaching,
  budget:60,decisions:[],gap:sum(parts.map(p=>p.gap)),discrepancy:sum(err.map(Math.abs)),windows:windows.map(v=>v.slice(0,2)),
  uncertainty:Math.sqrt(sum(parts.map(x=>sq(x.uncertainty)))),inherited:trained.parents.at(-1)||null,
  ambiguity:parts.flatMap(p=>p.alternatives).sort((a,b)=>b.via-a.via).slice(0,5)}
}
