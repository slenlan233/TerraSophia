'use strict'
// Device host. A dry jacket on an isolated column, one day per parallel exposure.
// Temperature difference and a known pulse are set independently. Reversing the
// matched probes changes the sign of their differential zero error.
function heatMeter(w,i,setting,nonce=0,unmetered=0){
 check(!w.limited&&publicCell(w,i)&&!w.geo.water[i],'仅限理想模式的公开陆地')
 const {gradient,pulse,orientation}=setting
 check([-1,0,1].includes(gradient)&&[0,.7].includes(pulse)&&[-1,1].includes(orientation)&&inRange(nonce,0,1000000))
 const sigma=.0012*(1+.7*w.instrument)
 const C=3.1+.85*w.geo.thermal[i]+.004186*w.a.deep[i],K=.16+.24*w.geo.porous[i]
 const bias=.13*(2*hash(71237^i^w.seed)/4294967296-1)
 const draw=rng(hash(i^w.seed^Math.imul(nonce+1,124771)^Math.imul(w.day+1,7771)))
 let z=-6
 for(let j=0;j<12;j++)z+=draw()
 const y=(basalInput(w.geo,i)+.0864*unmetered+K*(gradient+orientation*bias)+pulse)/C+sigma*z
 return {gradient,pulse,orientation,y,sigma}
}
// Measurement-only design. No site truth, source coordinates or physics callbacks.
// Update a linear information matrix with rank-one Gaussian observations.
function designHeat(read,max=8,reverse=true){
 check(inRange(max,4,16))
 const menu=[]
 for(const gradient of [-1,0,1])for(const pulse of [0,.7])for(const orientation of reverse?[-1,1]:[1])menu.push({gradient,pulse,orientation})
 const x=({gradient,pulse,orientation})=>[1,gradient,pulse,orientation]
 let m=[0,0,0,0],C=m.map((_,i)=>m.map((_,j)=>+(i===j))),sigma=.004
 const rows=[]
 const mul=u=>C.map(r=>dot8(r,u))
 const uncertainty=u=>Math.sqrt(Math.max(0,dot8(u,mul(u))))
 const sensitivity=()=>[1,0,-m[0]/Math.max(.05,m[2]),0].map(q=>q/(.0864*Math.max(.05,m[2])))
 for(let n=0;n<max;n++){
  const u=sensitivity(),s=uncertainty(u)
  if(n>=6&&s<.025)break
  const options=menu.map(a=>{
   const v=x(a),b=mul(v),pv=dot8(v,b)
   const gain=n<4?Math.log1p(pv/(sigma*sigma)):sq(dot8(u,b))/(pv+sigma*sigma)
   return {a,b,v,gain,pv}
  }).sort((a,b)=>b.gain-a.gain)
  const {a,b,v,gain,pv}=options[0],r=read({...a},n)
  check(r&&Number.isFinite(r.y)&&Number.isFinite(r.sigma)&&r.sigma>0&&r.sigma<1)
  sigma=r.sigma
  const innovation=r.y-dot8(m,v),den=pv+sigma*sigma
  m=m.map((q,j)=>q+innovation*b[j]/den)
  C=C.map((row,i)=>row.map((q,j)=>q-b[i]*b[j]/den))
  rows.push({...a,y:r.y,sigma,gain,rule:n<4?'rank':'variance'})
 }
 const identified=m[2]>0&&Math.max(...C.map((r,j)=>r[j]))<.001
 const scatter=Math.sqrt(mean(rows.map(r=>sq((dot8(x(r),m)-r.y)/r.sigma))))
 return {identified,rows,scatter,coef:m,cov:C,
  flux:identified?m[0]/(.0864*m[2]):null,sd:identified?uncertainty(sensitivity()):null,
  capacity:identified?1/m[2]:null,conductance:identified?m[1]/m[2]:null,
  offset:identified&&m[1]>0?m[3]/m[1]:null}
}
function heatEvidence(ids,read,reverse=true){
 check(ids.length>=5&&ids.length<=24&&new Set(ids).size===ids.length)
 const fits=ids.map(i=>({i,...designHeat((p,n)=>read(i,p,n),8,reverse)}))
 const valid=fits.filter(p=>p.identified&&p.scatter<2.5)
 const cost=sum(fits.map(p=>p.rows.length))
 if(valid.length<5)return {cost,fits,baseline:null,candidates:[],ambiguous:true}
 const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]
 const baseline=median(valid.map(p=>p.flux))
 const noise=1.25*median(valid.map(p=>p.sd))/Math.sqrt(valid.length)
 for(const p of valid){
  p.excess=p.flux-baseline
  p.z=p.excess/Math.hypot(noise,p.sd)
 }
 const candidates=valid.filter(p=>p.z>=4).sort((a,b)=>b.z-a.z).map(p=>p.i)
 return {cost,fits,baseline,candidates,ambiguous:false}
}
function heatStudy(lab,w,sites){
 const b=lab.book,field=b.latent.find(p=>p.k==='temp')
 const fit=sites.filter(p=>p.split==='fit')
 const base=fit.slice().sort((a,b)=>hash(a.i^w.day)-hash(b.i^w.day)).slice(0,9)
 const focus=field?fit.slice().sort((a,b)=>Math.abs(fieldAt(field,b))-Math.abs(fieldAt(field,a))):fit
 const ids=[...new Set([...base,...focus].map(x=>x.i))].slice(0,12)
 check(!w.limited&&lab.budget-b.spent>=8*ids.length,'需要理想模式和足够的量热经费')
 const nonce=(b.thermal.at(-1)?.id||0)+1
 const packet=heatEvidence(ids,(i,p,j)=>heatMeter(w,i,p,(nonce*16+j)%1000000))
 lab.charge(packet.cost,'thermometry')
 const item={...packet,id:nonce,day:w.day,field:field?.id||null}
 b.thermal.push(item)
 b.notes.push({day:w.day,text:'换向量热 #'+nonce+' · '+packet.cost+' 次曝光 · '+packet.candidates.length+' 处正热通量候选'})
 return item
}
