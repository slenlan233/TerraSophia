'use strict'
// One level of conservative refinement of the deep aquifer. The coarse store is a restriction
// (never a second physical reservoir). Fine variables are areal mm and MJ/m² on area A/n².
function patchInit10(w){
 const a=w.a,n=w.nest
 let i=-1,gradient=-1
 for(const j of w.land){
  const nb=w.near(j)
  if(nb.includes(j)||nb.some(q=>w.geo.water[q]))continue
  const g=sum(nb.map(q=>Math.abs(a.rockWater[q]-a.rockWater[j])))
  if(g>gradient){gradient=g;i=j}
 }
 check(i>=0,'无法在本地图确定细化区域')
 const V=new Float64Array(n*n).fill(a.rockWater[i]),H=new Float64Array(n*n).fill((12+CW*a.rockWater[i])*a.rockT[i])
 return w.patch={n,i,V,H,days:0,origin:w.day}
}
function deepPatch10(w,B,K){
 const q=w.patch||patchInit10(w),{n,i,V,H}=q,a=w.a,nb=w.near(i),m=n*n,h=w.dx/n
 check(V.length===m&&H.length===m&&q.n===w.nest&&inRange(i,0,w.N-1))
 const avg=x=>sum(x)/m
 // Match vertical exchanges accumulated on the parent over the day, with no reset of lateral anomalies.
 const v0=avg(V),incoming=a.rockWater[i],delta=incoming-v0
 for(let j=0;j<m;j++){
  if(delta<0)V[j]*=incoming/v0
  else V[j]+=delta
 }
 const dh=(12+CW*incoming)*a.rockT[i]-avg(H)
 for(let j=0;j<m;j++)H[j]+=dh
 const start=avg(V),e0=avg(H),dV=new Float64Array(m),dH=new Float64Array(m)
 const boundary=new Float64Array(4),heat=new Float64Array(4)
 const steps=Math.ceil(n/2),dt=DAY/steps
 let total=0,energy=0
 // Darcy discharge per unit parent area, positive in the forward direction.
 for(let step=0;step<steps;step++){
  const face=(j,k,side=-1)=>{
   const internal=side<0,r=internal?i:nb[side]
   const x=V[j],y=internal?V[k]:a.rockWater[r]
   const drop=(a.bed[i]-a.bed[r])+(x-y)/480
   const c=internal?K[i]:2*K[i]*K[r]/(K[i]+K[r])
   const dist=internal?h:(w.dx+h)/2
   const tentative=1000*c*(x+y)/960*drop*dt*h/(dist*w.area)
   const amount=clamp(tentative,-.24*y/(internal?m:n),.24*x/m)
   const temp=amount>=0?H[j]/(12+CW*x):internal?H[k]/(12+CW*y):a.rockT[r],enthalpy=CW*amount*temp
   dV[j]-=m*amount;dH[j]-=m*enthalpy
   if(internal){dV[k]+=m*amount;dH[k]+=m*enthalpy}
   else{boundary[side]+=amount;heat[side]+=enthalpy;total+=amount;energy+=enthalpy}
   B.deepVolume+=Math.abs(amount)
  }
  dV.fill(0);dH.fill(0);boundary.fill(0);heat.fill(0)
  for(let j=0;j<m;j++){
   if(j%n===0)face(j,0,0)
   if((j+1)%n===0)face(j,0,1);else face(j,j+1)
   if(j<n)face(j,0,2)
   if(j>=m-n)face(j,0,3);else face(j,j+n)
  }
  for(let j=0;j<m;j++){
   V[j]+=dV[j];H[j]+=dH[j]
   check(V[j]>=0&&Number.isFinite(H[j]),'地下网格失稳')
  }
  nb.forEach((r,k)=>{
   const e=(12+CW*a.rockWater[r])*a.rockT[r]+heat[k]
   a.rockWater[r]+=boundary[k];a.rockT[r]=e/(12+CW*a.rockWater[r])
  })
 }
 a.rockWater[i]=avg(V);a.rockT[i]=avg(H)/(12+CW*a.rockWater[i])
 q.days++;q.exchange=total;q.heat=energy;q.waterError=avg(V)-start+total;q.energyError=avg(H)-e0+energy
}
