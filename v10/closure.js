'use strict'
// Field identification from the public prefix only. All water inputs/outputs in mm per daily transition.
// The last regressor (signed neighbour moisture gradient) is fitted jointly but realised on conservative faces.
function driver10(p,x){
 return [x[0],x[1],x[2],x[3],x[4],p.temp,p.air,p.light,p.g,p.leaf,p.humid,p.temp-p.air,
  Math.max(0,p.temp)*p.g,p.light*(1-p.humid),p.cloud*p.humid]
}
function boundaryFit10(pairs,moves){
 const X=pairs.map(({p,x})=>driver10(p,x))
 const stats=X[0].map((_,j)=>moment(X.map(row=>row[j])))
 const norm=X.map(r=>r.map((v,k)=>clamp((v-stats[k].m)/Math.max(stats[k].sd,.0001),-4,4)))
 const cap=p=>p.m>.015?clamp(p.soil/p.m,40,120):70
 const d=pairs.map(({p})=>((p.nb_m??p.m)-p.m)*cap(p))
 let face=0
 const models=moves[0].map((_,i)=>{
  const e=pairs.map(({y},j)=>y[i]-moves[j][i])
  const center=mean(e),span=Math.max(1e-8,...e.map(Math.abs))
  for(let j=0;j<e.length;j++)e[j]-=center
  const cols=stats.map((_,k)=>norm.map(r=>r[k]))
  if(i===1)cols.push(d)
  const beta=cols.map(()=>0)
  const den=cols.map(c=>dot8(c,c)+.18*c.length)
  for(let pass=0;pass<16;pass++)for(let l=0;l<cols.length;l++){
   const c=cols[l],prev=beta[l]
   let z=prev+(dot8(c,e)-.18*c.length*prev)/den[l]
   if(l===stats.length)z=clamp(z,0,.65)
   for(let j=0;j<e.length;j++)e[j]-=c[j]*(z-prev)
   beta[l]=z
  }
  if(i===1)face=beta.pop()
  return {center,span,beta,rmse:Math.sqrt(dot8(e,e)/e.length)}
 })
 return {models,face,stats,n:X.length}
}
function forcingEstimate10(driver,p,x){
 const row=driver10(p,x).map((v,j)=>clamp((v-driver.stats[j].m)/Math.max(driver.stats[j].sd,.0001),-4,4))
 return driver.models.map(t=>clamp(t.center+dot8(t.beta,row),-t.span,t.span))
}
// A closed finite-volume lateral step between public patch cells. Never treat station indices as adjoining cells.
function soilFaces10(stocks,capacities,neighbors,f){
 const d=new Float64Array(stocks.length)
 if(!(f>0))return d
 for(let j=0;j<stocks.length;j++)for(const k of neighbors[j]){
  if(k<=j)continue
  const a=capacities[j],b=capacities[k]
  const q=.25*f*Math.min(a,b)*(stocks[j][1]/a-stocks[k][1]/b)
  d[j]-=q;d[k]+=q
 }
 for(let j=0;j<stocks.length;j++){stocks[j][1]+=d[j];check(stocks[j][1]>=-1e-12,'理论水头差输运越界')}
 return d
}
