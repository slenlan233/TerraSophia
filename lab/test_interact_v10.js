'use strict'
// UI regression. Only the real saved hot sections of the first-decade run are mounted.
// A complete guarded SQLite export separately checks the cold chain. No personal Edge profile.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),cp=require('node:child_process')
const {pathToFileURL}=require('node:url'),z=require('node:zlib'),v8=require('node:v8'),{sha,engine}=require('./runstore_v10')
if(process.argv[2]==='fixture'){
 const d=+process.argv[3],dst=process.argv[4]
 assert([1825,3650].includes(d)&&/^fixture_v10_\d+_D\d+\.gs10$/.test(dst))
 const bytes=fs.readFileSync('V10_FREEZE_9119/run10_9119/D'+d+'.bin')
 const manifest=require('./V10_FREEZE_9119/SHA256SUMS.json')
 assert.equal(sha(bytes),manifest['run10_9119\\D'+d+'.bin'])
 const {state}=v8.deserialize(z.inflateRawSync(bytes))
 require('./build_v10').pagedBackup10(state,{tail:null,coldBytes:0,limits:{days:30,seconds:180,memory:768,archiveMB:256}}).then(async blob=>{
  fs.writeFileSync(dst,Buffer.from(await blob.arrayBuffer()),{flag:'wx'})
  console.log(sha(bytes))
 }).catch(e=>{console.error(e);process.exitCode=1})
 return
}
const id=Date.now(),output='interact_v10_'+id+'.json',report={start:new Date().toISOString(),engine:engine(),file:sha(fs.readFileSync('grid_scientist_v10.html')),errors:[],stages:[],workers:0}
const flush=()=>fs.writeFileSync(output,JSON.stringify(report,null,2),{flush:true})
async function main(){
 assert.equal(+process.env.GRID_GUARD_PID,process.ppid)
 console.log(output)
 const [arg='485']=process.argv.slice(2),inputs=[]
 assert(['485','1825','3650','all','decade'].includes(arg))
 for(const d of [485,1825,3650])if(arg==='all'||d===+arg||(arg==='decade'&&d===3650)){
  let src,hash
  if(arg==='decade'){
   src=fs.readdirSync('.').filter(s=>/^Decade_247159_D3650_\d+\.gs10all$/.test(s)).sort().at(-1)
   const fd=fs.openSync(src,'r'),chunk=Buffer.alloc(262144),h=require('node:crypto').createHash('sha256')
   try{for(;;){const n=fs.readSync(fd,chunk,0,chunk.length);if(!n)break;h.update(chunk.subarray(0,n))}}finally{fs.closeSync(fd)}
   hash=h.digest('hex')
  }else if(d===485){
   src=fs.readdirSync('.').filter(f=>/^station10_trial2.sqlite-D485-\d+\.gs10all$/.test(f)).sort().at(-1)
   assert(src,'Requires guarded station trial2 at D485, command export')
   hash=sha(fs.readFileSync(src))
  }else{
   src='fixture_v10_'+id+'_D'+d+'.gs10'
   const t=cp.spawnSync(process.execPath,['--max-old-space-size=248',__filename,'fixture',String(d),src],{windowsHide:true,encoding:'utf8',timeout:20000})
   assert.equal(t.status,0,t.stderr);hash=t.stdout.trim()
  }
  inputs.push({d,src,hash})
 }
 const {chromium}=require('./.v8-browser/node_modules/playwright-core')
 const browser=await chromium.launch({headless:true,channel:'msedge'})
 report.edge=browser.version()
 let p
 try{
  for(const input of inputs){
   const {d,src}=input
   const s={...input};report.stages.push(s);flush()
   p=await browser.newPage({viewport:{width:1440,height:1000}})
   p.on('pageerror',e=>report.errors.push(e.stack))
   p.on('worker',()=>report.workers++)
   p.on('dialog',d=>d.accept())
   p.setDefaultTimeout(90000)
   const click=id=>p.locator('#'+id).click(),tab=k=>p.locator('#tabs button').nth(k).click(),text=id=>p.locator('#'+id).textContent()
   const day=n=>p.waitForFunction(n=>document.querySelector('#runState').textContent.includes('D'+n+'  ·  已暂停'),n)
   await p.goto(pathToFileURL(path.resolve('grid_scientist_v10.html')).href)
   await day(36);s.boot=true;flush();console.log('Boot')
   await p.setInputFiles('#read10',src);await day(d)
   s.start=await text('wallet');s.title=await text('worldName');flush();console.log('Restored',d)
   await tab(12)
   s.graph=await p.locator('#growth10 svg circle').count()
   s.parents=await p.locator('#lineage10 article').count()
   assert(s.graph&&s.parents)
   if(d===485||arg==='decade'){
    await p.locator('#science10 details').filter({has:p.locator('#historyRoot10')}).locator('summary').click()
    await click('historyRoot10');await p.waitForFunction(()=>document.querySelector('#historyRange10').textContent.includes('归档 D'))
    s.archive=await text('historyRange10')
   }
   await tab(11);await p.fill('#until',String(d+18));await p.selectOption('#speed','98')
   await tab(9)
   await click('plus');await click('plus')
   const area=await p.locator('#map').boundingBox()
   assert(area.width>100&&area.height>100)
   const x=area.x+area.width*.5,y=area.y+area.height*.5
   await p.mouse.move(x,y)
   await p.evaluate(()=>{
    window.lag={frames:[],latency:[],long:[],inputs:0}
    const loop=t=>{lag.frames.push(t);if(lag.frames.length<2400)requestAnimationFrame(loop)}
    requestAnimationFrame(loop)
    new PerformanceObserver(e=>lag.long.push(...e.getEntries().map(v=>v.duration))).observe({type:'longtask'})
    document.querySelector('#map').addEventListener('pointermove',e=>{
     if(!e.buttons)return
     lag.inputs++
     const start=e.timeStamp
     requestAnimationFrame(()=>lag.latency.push(performance.now()-start))
    })
   })
   await click('play');await click('auto')
   await p.mouse.move(x,y);await p.mouse.down()
   for(let k=0;k<72;k++)await p.mouse.move(x+Math.sin(k/9)*64,y+Math.cos(k/14)*40)
   await p.mouse.up();await p.mouse.wheel(0,-108)
   s.drag=await p.evaluate(()=>{
    const {frames,latency,long,inputs}=lag
    const n=frames.length,by=latency.toSorted((a,b)=>a-b)
    return {inputs,n,fps:1000*(n-1)/(frames.at(-1)-frames[0]),p95:by[Math.ceil(.95*by.length)-1],long,latency}
   })
   flush();assert(s.drag.inputs>=60)
   s.panels=[]
   for(const j of [10,9,6,8,3,5,14,13,1,0,2,4,7,11,12]){
    await tab(j)
    const state=await text('runState')
    s.panels.push([j,state]);assert(state.includes('演化 + 科研'),state)
   }
   await day(d+18);s.end=await text('wallet');s.zoom=await text('zoom');flush();console.log('Finished',d+18)
   assert.notEqual(s.start,s.end)
   await click('save');await p.waitForFunction(d=>document.getElementById('toast').textContent.includes('已保存 · D'+d),d+18)
   await click('tick');await day(d+19);await click('load');await day(d+18)
   s.restored=await text('wallet');assert.equal(s.end,s.restored)
   assert.equal(report.errors.length,0);flush()
   console.log(d,s.drag.inputs,s.drag.fps,s.drag.p95,s.end)
   await p.context().close()
  }
  report.success=true
 }catch(e){
  report.diagnostic=await p?.evaluate(()=>['runState','toast','workState','guard10'].map(i=>document.getElementById(i)?.textContent)).catch(()=>null)
  throw e
 }finally{await browser.close()}
}
main().catch(e=>{report.failure=e.stack;console.error(e.stack.slice(0,500),report.diagnostic);process.exitCode=1}).finally(()=>{report.end=new Date().toISOString();flush()})
