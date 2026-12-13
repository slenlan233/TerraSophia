'use strict'
// A theory of the instrument, fitted only to earlier one-hour re-labelling experiments.
// The transition acts on row vectors. Unresolved paths within an hour remain unresolved.
function learnOperator(readings){
 check(readings.length===8)
 const n=readings[0].before.length
 return readings.map(({start,end,dye,before,uncertainty,precision})=>{
  check(end===start+1&&n===7)
  const P=dye.map((row,i)=>{
   const outs=row.map((x,j)=>i===j||x<=3*uncertainty?0:x)
   const divisor=Math.max(before[i],sum(outs),1e-10)
   const p=outs.map(x=>x/divisor)
   p[i]=Math.max(0,1-sum(p))
   return p
  })
  return {start,P,mass:before.slice(),scale:uncertainty/precision}
 })
}
function planOperator(record,limit=40){
 const training=record.operator
 check(training?.length===8&&inRange(limit,2,40),'尚缺逐时复测')
 const n=7,identity=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)))
 for(const v of training){
  check(v.mass.length===n&&v.mass.every(x=>Number.isFinite(x)&&x>=0))
  check(v.P.length===n&&v.P.every(p=>p.length===n&&p.every(x=>x>=0&&x<=1)&&Math.abs(sum(p)-1)<1e-7))
  check(v.scale>0&&Number.isFinite(v.scale))
 }
 const risk=[],scale=mean(training.map(x=>x.scale))
 let tried=0
 // Virtual interventions compare keeping the same label with replacing it at each hour.
 // Both use the same inferred exchange matrices. Neither is counted as a real experiment.
 for(let l=0;l<24;l++){
  const start=training[Math.floor(l/3)].mass
  let product=identity,stock=start.slice()
  const expected=identity.map(r=>r.map(()=>0))
  risk[l]=[]
  for(let h=l+1;h<=24;h++){
   const P=training[Math.floor((h-1)/3)].P
   const next=identity.map(r=>r.map(()=>0)),out=stock.map(()=>0)
   for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    expected[i][j]+=stock[i]*P[i][j];out[j]+=stock[i]*P[i][j]
    for(let k=0;k<n;k++)next[i][j]+=product[i][k]*P[k][j]
   }
   product=next;stock=out
   let value=0
   for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(i!==j)value+=Math.abs(start[i]*product[i][j]-expected[i][j])
   risk[l][h]=value
  }
 }
 // A window costs 2 or 4. Compare predicted multi-hop bias with the propagated noise.
 // Counts of low/high precision measurements, rather than the budget alone, determine total variance.
 const rows=Array.from({length:25},()=>new Map())
 rows[0].set(0,{lo:0,hi:0,bias:0,prev:null})
 for(let l=0;l<24;l++)for(const p of rows[l].values()){
  for(const q of [.002,.0001]){
   const lo=p.lo+Number(q===.002),hi=p.hi+Number(q===.0001)
   if(2*lo+4*hi>limit)continue
   const key=lo*32+hi
   for(let h=l+1;h<=24;h++){
    tried++
    const old=rows[h].get(key),bias=p.bias+risk[l][h]
    if(!old||bias<old.bias)rows[h].set(key,{lo,hi,bias,prev:p,edge:[l,h,1,q]})
   }
  }
 }
 const score=p=>p.bias+n*scale*Math.sqrt(p.lo*.002**2+p.hi*.0001**2)
 const options=[...rows[24].values()].sort((a,b)=>score(a)-score(b))
 const winner=options[0],windows=[]
 for(let p=winner;p.prev;p=p.prev)windows.unshift(p.edge)
 return {id:record.id,windows,tried,loss:score(winner),runner:options[1]?score(options[1]):null,risks:[risk[0][12],risk[12][24]],bias:winner.bias,noise:score(winner)-winner.bias,kind:'operator',reference:record.day}
}
