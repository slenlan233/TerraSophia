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
function planSequential10(i,read,keys,prior,seed,{fixed=false,random=false}={}){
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
  if(kind==='check')hold.push(row)
  else {records.push(row);windows.push([l,h,1,q])}
  return row
 }
 // Four sentinel intervals become data in the reconstruction, no duplicate counting.
 const pilot=[0,6,12,18].map((l,k)=>measure(l,l+1,.0001,301+k,'pilot'))
 const off=v=>v.dye.flatMap((row,j)=>row.filter((_,k)=>j!==k))
 const risk=pilot.map((p,k)=>{
  const a=off(p),b=off(pilot[k+1]||pilot[k-1])
  const variation=sum(a.map((x,j)=>Math.max(0,Math.abs(x-b[j])-2*p.uncertainty)))/12
  const gap=Math.min(p.gap,sum(a))
  return {alias:variation+gap,sigma:p.uncertainty/p.precision,active:Math.max(1,a.filter(x=>x>3*p.uncertainty).length)}
 })
 const features=(l,h,q)=>{
  const f=risk[Math.floor(l/6)]
  return [f.alias*(h-l-1),f.sigma*f.active*q/(h-l)]
 }
 const price=(l,h,q)=>{const [x,z]=features(l,h,q);return trained.a*x+trained.b*z}
 // Bounded program synthesis. Enumerate stop, extend and change-meter actions
 // between sentinel slots. No loop or expression is supplied to the host by an agent.
 const dp=Array.from({length:25},()=>Array(45))
 dp[0][0]={loss:0,path:[]}
 for(let l=0;l<24;l++)for(let c=0;c<=44;c++){
  const prev=dp[l][c]
  if(!prev)continue
  if(l%6===0){dp[l+1][c]=prev;continue}
  for(let h=l+1;h<=l+6-l%6;h++)for(const q of [.002,.0001]){
   const cost=c+compileProgram(operationsFor(i,l,h,1,q)).cost
   if(cost>44)continue
   const loss=prev.loss+price(l,h,q)*(h-l);tried++
   if(!dp[h][cost]||loss<dp[h][cost].loss)dp[h][cost]={loss,path:[...prev.path,[l,h,q]]}
  }
 }
 const finalists=dp[24].filter(Boolean).sort((a,b)=>a.loss-b.loss)
 let chosen=finalists[0].path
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
 const links=[]
 for(let j=0;j<n;j++)for(let k=0;k<n;k++)if(j!==k){
  const value=sum(parts.map(v=>denoise(v.dye[j][k],v)))
  if(value>0)links.push({from:keys[j],to:keys[k],value})
 }
 // Decisions and predicted fluxes are now frozen. Validation has fresh meter noise.
 const cost=spent,err=[],base=[]
 const hr=rng(hash(seed^92345))
 for(let k=0;k<4;k++){
  const h=k*6+1+Math.floor(hr()*5),p=parts.find(t=>t.start<=h&&h<t.end)
  const v=measure(h,h+1,.0001,900+k,'check'),length=p.end-p.start
  const d=off(p),truth=off(v)
  const errors=truth.map((x,j)=>denoise(d[j],p)/length-denoise(x,v))
  err.push(...truth.map((x,j)=>denoise(d[j],p)/length-x));base.push(...truth)
  const [x,z]=features(p.start,p.end,p.precision),y=sum(errors.map(Math.abs))
  const scale=Math.max(1e-10,x+z+y)
  teaching.push([x/scale,z/scale,y/scale])
 }
 const loss=sum(err.map(Math.abs))/Math.max(1e-8,sum(base))
 const utility=1-Math.min(2,loss)-.04*spent/76
 const policy=fixed?'fixed24':random?'random24':'adaptive'
 const design={kind:'sequential',tried,risks:risk.map(x=>x.alias),trained,windows,loss:sum(chosen.map(([l,h,q])=>price(l,h,q)*(h-l))),runner:finalists[1]?.loss??null}
 const tree=['measure',pilot.map(v=>v.ops),['solve',policy,trained.a,trained.b],['collect',chosen],['verify',hold.map(v=>v.ops)]]
 return {keys,policy,records,links,cost,total:spent,utility,hold,loss,repeatError:rms8(err),trace,tree,design,teaching,
  budget:60,decisions:[],gap:sum(parts.map(p=>p.gap)),discrepancy:sum(err.map(Math.abs)),windows:windows.map(v=>v.slice(0,2)),
  uncertainty:Math.sqrt(sum(parts.map(x=>sq(x.uncertainty)))),inherited:trained.parents.at(-1)||null,
  ambiguity:parts.flatMap(p=>p.alternatives).sort((a,b)=>b.via-a.via).slice(0,5)}
}
