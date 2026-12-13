'use strict'
// The evaluator creates the challenges. No mechanism label or source field is given to the analyst.
const fs=require('node:fs'),assert=require('node:assert/strict'),v=require('./build_v10'),v9=require('./build_v9'),{engine,sha}=require('./runstore_v10')
const file='inversion_v10_'+Date.now()+'.json'
const result={script:sha(fs.readFileSync(__filename)),engine:engine(),start:new Date().toISOString(),panel:[],maps:[]}
const avg=a=>a.length?a.reduce((n,x)=>n+x,0)/a.length:null
function test(j){
 const seed=397903+2371*j,instrument=Math.floor(j/2)%3
 const w=new v.World({size:0,preset:Math.floor(j/2)%4,seed,instrument})
 const sites=v.surveyDesign(w),fit=sites.filter(p=>p.split==='fit'),ids=fit.slice(0,12).map(p=>p.i)
 const target=ids[(71*j+29)%ids.length],source=j%2!==0
 const strength=source?[.12,.21,.32,.46][Math.floor(j/6)%4]:0
 w.geo.heat.fill(0)
 // Background nuisances occur both with and without an anomalous basal source.
 for(const i of w.land){
  const d=w.distance(i,target),shape=Math.exp(-.5*(d/2.25)**2)
  w.geo.heat[i]=shape*strength
  w.geo.thermal[i]*=1+1.7*shape
  w.a.soil[i]*=1-.65*shape
  w.a.m[i]=w.a.soil[i]/w.geo.cap[i]
  w.a.f[i]*=1-.72*shape
  w.a.air[i]+=shape*3
 }
 const read=(i,p,n)=>v.heatMeter(w,i,p,n)
 const fitReversed=v.heatEvidence(ids,read),plain=v.heatEvidence(ids,read,false)
 assert(plain.ambiguous)
 const chosen=fitReversed.candidates[0],estimate=fitReversed.fits.find(f=>f.i===target)
 if(source){
  // Additional unobserved boundary energy producing the same intercept, without a native anomaly.
  const orig=w.geo.heat[target],without=w.clone()
  without.geo={...w.geo,heat:new Float32Array(w.N)}
  const eq=v.designHeat((p,n)=>v.heatMeter(without,target,p,n,orig))
  assert(Math.abs(estimate.flux-eq.flux)<1e-10)
 }
 result.panel.push({seed,source,instrument,target,strength,estimate:estimate.flux,truth:w.geo.heat[target]+.07,chosen,location:chosen!==undefined?w.distance(target,chosen):null,wrongLocation:source&&chosen!=null&&chosen!==target,fitReversed,rankDeficient:plain.ambiguous})
 if(j<24){
  // Map-wide screening. The anomaly is not forced to lie in the active survey's subset.
  const frames=[v.sweep(w,sites)]
  for(let d=0;d<12;d++){w.step();if(w.day%2===0)frames.push(v.sweep(w,sites))}
  const a=v9.inferFields(sites,frames,w.W,w.H,null)
  const prior=a.filter(x=>x.field.quality>.085).slice(0,5).map(x=>x.field)
  const f=prior.find(x=>x.k==='temp')
  const lab=new v.Observatory(w)
  lab.book.latent=structuredClone(prior)
  const u=lab.dispatch('thermal_probe',{}),hot=u.candidates[0]
  const peak=f?.components[0]
  result.maps.push({seed,source,instrument,target,strength,prior,alarm:!!f,oldDistance:peak?Math.hypot(peak.x-target%w.W,peak.y-Math.floor(target/w.W)):null,active:u,detected:hot!=null,newDistance:hot!=null?w.distance(target,hot):null,covered:u.fits.some(r=>w.distance(target,r.i)<3)})
 }
}
function summary(){
 const pos=result.panel.filter(p=>p.source),neg=result.panel.filter(p=>!p.source)
 const m1=result.maps.filter(p=>p.source),m0=result.maps.filter(p=>!p.source)
 const hits=pos.filter(p=>p.chosen!=null)
 return {panel:{positive:pos.length,negative:neg.length,anyHit:hits.length,exact:hits.filter(p=>!p.wrongLocation).length,meanDistance:avg(hits.map(p=>p.location)),falsePositive:neg.filter(p=>p.chosen!=null).length,unidentifiedWithoutReversal:result.panel.filter(p=>p.rankDeficient).length,meanCost:avg(result.panel.map(p=>p.fitReversed.cost)),fluxRMSE:Math.sqrt(avg(result.panel.map(p=>(p.estimate-p.truth)**2))),within2SD:avg(result.panel.map(p=>Number(Math.abs(p.estimate-p.truth)<2*p.fitReversed.fits.find(f=>f.i===p.target).sd)))},maps:{n:m1.length,neg:m0.length,covered:m1.filter(r=>r.covered).length,v9TempScreen:[m1.filter(x=>x.alarm).length,m0.filter(x=>x.alarm).length],v10AdditionalInstrument:[m1.filter(x=>x.detected).length,m0.filter(x=>x.detected).length]}}
}
try{
 const limited=new v.Observatory(new v.World({size:0,limited:true}))
 assert.equal(limited.call('thermal_probe').ok,false);assert.equal(limited.book.spent,0)
 for(let j=0;j<120;j++){
  test(j)
  if(j%8===7)fs.writeFileSync(file,JSON.stringify(result))
 }
 result.summary=summary();console.log(result.summary)
}catch(e){result.failure=e.stack;throw e}finally{result.end=new Date().toISOString();fs.writeFileSync(file,JSON.stringify(result));console.log(file)}
