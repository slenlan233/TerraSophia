'use strict'
const v=require('./build_v9'),assert=require('node:assert/strict'),fs=require('node:fs')
const r={node:process.version,seed:31037}
const w=new v.World({seed:r.seed,size:0}),lab=new v.Observatory(w)
for(let j=0;j<33;j++)lab.step()
lab.plan();lab.dispatch('trace_exchange',{i:lab.ids[0]});lab.dispatch('forecast_patch',{i:lab.ids[0],days:96})
const p=lab.dispatch('get_balance')
assert(p.law.passed&&p.accepted)
assert.equal(lab.dispatch('balance_readings').length,312)
assert.equal(lab.dispatch('predict_column',{run:33,days:96,value:23}).path.length,96)
const deny=(name,args={})=>assert(!lab.call(name,args).ok,name)
for(const k of ['ledger','natural_history','read_hidden','forecastExam'])deny(k)
for(const k of ['get_system','get_fields','get_balance','get_forecasts','get_trials','balance_readings','search_knowledge']){
 const data=lab.dispatch(k)
 assert(!/"(geo|sources|seed|ledger|subT|hold|shadow|audits|seasonName)"/.test(JSON.stringify(data)))
}
for(let i of v.stationIds(w,true)){
 for(let k of ['observe_region','forecast_patch','create_experiment'])deny(k,{i,...(k==='create_experiment'?{k:'m'}:{})})
}
assert(!lab.ids.some(i=>w.near(i).some(j=>v.stationIds(w,true).includes(j))))
deny('check_equation',{ast:['mul','temp','g'],k:'temp'})
deny('check_equation',{ast:['add','m','temp'],k:'m'})
deny('check_equation',{ast:['add','ground',1],k:'m'})
deny('check_equation',{ast:['sub','temp','air'],k:'temp'})
assert(lab.call('check_equation',{ast:['add','air',['sub','temp','air']],k:'temp'}).ok)
assert.equal(v.convertUnit(1,'m','mm'),1000)
assert.equal(v.convertUnit(0,'degC','K'),273.15)
assert.deepEqual(v.dimension(['sqrt',['mul','wind','wind']]),v.dimension('wind'))
const trace=lab.dispatch('get_traces')
assert.equal(trace.length,1)
assert.equal(lab.tracerAudit.length,3)
assert(!/ledger|audit|realLinks|source|"geo"|"seed"/.test(JSON.stringify(trace)))
deny('trace_exchange',{i:v.stationIds(w,true)[0]})
r.units=r.private=true
const before=JSON.stringify(lab.twin.main)
for(let j=0;j<2;j++)lab.step()
const other=v.unpack(structuredClone(v.pack(w,lab,lab.ids[0])))
for(let j=0;j<5;j++){lab.step();other.obs.step()}
assert.deepEqual(w.a,other.w.a)
assert.deepEqual(w.animals,other.w.animals)
assert.deepEqual(lab.book,other.obs.book);assert.deepEqual(lab.tracerAudit,other.obs.tracerAudit)
assert.deepEqual(lab.twin,other.obs.twin)
assert.equal(before,JSON.stringify(lab.twin.main))
r.freeze=r.restore=true
const b=new v.Branches(w,lab.ids[18],'m')
b.simulate(5);assert.deepEqual(b.a.a,b.b.a)
assert.deepEqual(b.a.animals,b.b.animals)
r.matched=true
r.micro=[]
for(const mm of [.0001,.001,1]){
 const res=lab.dispatch('probe_water',{i:lab.ids[18],value:mm,days:16})
 r.micro.push(res)
}
const b0=new v.World({size:0})
for(const k of ['herb','fungus','sedge','legume','anaerobe','algae','grazer'])b0.a[k].fill(0)
for(let d=0;d<30;d++)b0.step()
for(const k of ['herb','fungus','sedge','legume','anaerobe','algae','grazer'])assert.equal(Math.max(...b0.a[k]),0)
r.absence=true
for(const ast of [['add','temp','m'],['div','g',0],['sqrt',-1],['sin','soil'],['log1p',-1]]){
 deny('define_variable',{ast});deny('register_expression',{ast,k:'m'});deny('check_equation',{ast,k:'m'})
}
const valid=lab.dispatch('define_variable',{ast:['sub','temp','air']})
assert(valid.unit.v[3]===1)
deny('register_expression',{k:'m',ast:valid.name})
deny('run_program',{ops:[['eval','ledger']]})
const ops=[['sample',lab.ids[0]],['advance',0],['label'],['advance',1],['measure',.002],['mean']]
const packet=lab.dispatch('run_program',{ops})
assert(packet.cost===2&&!('flow' in packet))
ops[0][1]=v.stationIds(w,true)[0];deny('run_program',{ops})
ops[0][1]=lab.ids[0];ops[3][1]=25;deny('run_program',{ops})
const eight=require('./build_v8'),oldWorld=new eight.World({size:0}),prior=new eight.Observatory(oldWorld)
for(let n=0;n<16;n++)prior.step()
prior.plan()
for(let n=0;n<6;n++)prior.step()
const migrated=v.unpack(structuredClone(eight.pack(oldWorld,prior,prior.ids[0])))
assert.equal(migrated.obs.book.papers.length,1)
assert(migrated.obs.book.papers[0].stale)
migrated.obs.step();assert(Math.abs(migrated.w.ledger.nitrogen.error)<1e-5)
r.migration=true
v.setCredits(lab,{mode:'fixed',initial:0},0,true)
const unspent=lab.book.spent
for(let i=0;i<8;i++){lab.plan();lab.step()}
assert.equal(lab.book.spent,unspent)
v.setCredits(lab,{mode:'renew',period:2,amount:17,cap:31})
lab.step();lab.step();assert.equal(lab.credit.balance,17)
lab.step();lab.step();assert.equal(lab.credit.balance,31)
lab.plan();assert(lab.book.spent>unspent)
v.setCredits(lab,{mode:'free'})
lab.charge(120000);assert.equal(lab.budget,Infinity)
assert.equal(v.unpack(structuredClone(v.pack(w,lab,0))).obs.budget,Infinity)
r.credits=true
assert.deepEqual(v.invalidation([{id:1,deps:[]},{id:2,deps:[1]},{id:3,deps:[2]}],1),[1,2,3])
r.invalidate=true
r.scale=[]
for(const dx of [5000,10000,20000,40000]){
 const u=new v.World({size:0,dx,seed:31037})
 for(let t=0;t<12;t++)u.step()
 assert(Number.isFinite(u.ledger.energy.error))
 r.scale.push({dx,area:u.area,n:u.ledger.steps,transport:u.ledger.airSteps,cfl:u.ledger.cfl,volume:u.ledger.water.after*u.area/1000})
}
fs.writeFileSync('integrity_v9.json',JSON.stringify(r,null,1))
console.log(r.scale)
