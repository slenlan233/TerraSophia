'use strict'
// Conservative daily lateral exchange of deep pore water and its sensible heat.
// Effective saturated thickness = water column / specific yield. K is harmonic at faces.
function subsurface10(w,B,buf){
 if(w.sealed||w.deepFlow===false)return
 const {W,N,dx,a,geo}=w,[dv,dh,k]=buf
 const nested=w.nest&&N>=64&&!w.labClimate?(w.patch||patchInit10(w)).i:-1
 dv.fill(0);dh.fill(0)
 for(let i=0;i<N;i++)k[i]=1e-7+3e-5*sq(geo.porous[i])
 for(let i=0;i<N;i++){
  const l=a.rockWater[i]/480,z=a.bed[i]-1.8+l
  for(let f=0;f<2;f++){
   const j=f?i+W:i+1
   if(i===nested||j===nested||j>=N||(!f&&j%W===0))continue
   const r=a.rockWater[j]/480,drop=z-(a.bed[j]-1.8+r),s=drop>0?i:j
   const amount=Math.min(.24*a.rockWater[s],darcy(2*k[i]*k[j]/(k[i]+k[j]),(l+r)/2,Math.abs(drop),dx,DAY))
   const move=drop>0?amount:-amount,heat=CW*move*a.rockT[s]
   dv[i]-=move;dv[j]+=move;dh[i]-=heat;dh[j]+=heat;B.deepVolume+=amount
  }
 }
 for(let i=0;i<N;i++){
  const heat=(12+CW*a.rockWater[i])*a.rockT[i]+dh[i]
  a.rockWater[i]+=dv[i];a.rockT[i]=heat/(12+CW*a.rockWater[i])
 }
 if(nested>=0)deepPatch10(w,B,k)
}
// Equal-volume exchange between the mobile column and the fixed lower basin.
// A linear density proxy and surface wind set the relaxation time, not a seasonal label.
function mixWater10(w,i,B,dt){
 const a=w.a,V=a.pool[i],D=a.basinDepth[i]
 if(!(V>0&&D>0))return
 const L=a.basinHeat[i]/(CW*D),T=a.temp[i]
 const stability=.78*1000*(a.basinSalt[i]/D-a.saltMass[i]/V)+.2*(T-L)
 const shear=.004*(sq(a.u[i])+sq(a.v[i]))
 const rate=.012+(.11+shear)/(1+4*Math.max(0,stability))+1.4*clamp(-stability)
 const volume=(1-Math.exp(-dt*rate))*V*D/(V+D),h=CW*(T-L)*volume
 const sal=volume*(a.saltMass[i]/V-a.basinSalt[i]/D)
 const nutrient=volume*(a.waterN[i]/V-a.basinN[i]/D)
 const oxygen=volume*(a.oxygen[i]/V-a.basinO[i]/D)
 a.saltMass[i]-=sal;a.basinSalt[i]+=sal;a.waterN[i]-=nutrient;a.basinN[i]+=nutrient
 a.oxygen[i]-=oxygen;a.basinO[i]+=oxygen
 a.basinHeat[i]+=h;a.temp[i]-=h/capacity(w,i)
 B.basinMix+=volume;B.basinHeatFlux+=h
}
